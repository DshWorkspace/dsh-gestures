import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { realpath } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { promisify } from 'node:util'

const command = promisify(execFile)

/** 在验收用的 DSH_HOME 中写入三页原生会话历史，返回可加入工作区的会话 ID。 */
export async function seedHistory(dsh, home, cwd) {
  const { stdout } = await command('which', [dsh])
  const requireFromDsh = createRequire(await realpath(stdout.trim()))
  const [cordis, sessions, persistence, llm] = await Promise.all(
    ['cordis', 'dsh-session', 'dsh-session-persistence-jsonl', 'dsh-llm'].map(name => (
      import(pathToFileURL(requireFromDsh.resolve(`@deepseek-ai/${name}`)))
    )),
  )
  const ctx = new cordis.Context()
  try {
    // 直接使用各版共有的持久化接口，不依赖会话服务的注册和生命周期。
    await ctx.plugin(persistence, { root: join(home, 'sessions') })
    const header = sessions.buildSessionHeader(`session-${randomUUID()}`, { cwd })
    const writer = await ctx.sessionPersistence.create(header)
    try {
      const events = [{ type: 'session/title', data: { title: 'Gesture history', messageSeqs: [], source: { kind: 'user' } } }]
      for (let turn = 1; turn <= 125; turn++) {
        const message = llm.createUserMessage({
          content: [{ type: 'text', text: `Gesture fixture message ${turn}` }],
          source: { kind: 'user' },
        })
        events.push(
          { type: 'turn/start', data: { turn } },
          { type: 'user/message', data: message, surfaceOp: 'append' },
          { type: 'turn/end', data: { turn, reason: { kind: 'completed' } } },
        )
      }
      await writer.append(events.map((event, seq) => ({ ...event, seq, time: Date.now() })))
      await writer.flush()
    } finally {
      await writer.close()
    }
    return header.id
  } finally {
    await ctx.fiber.dispose()
  }
}
