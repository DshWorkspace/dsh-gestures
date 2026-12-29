import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'

/** 同一个工作区覆盖长目录、两版代码预览、Markdown 和三页纯文本。 */
export async function seedFiles(directory) {
  await Promise.all([
    ...Array.from({ length: 80 }, (_, i) => writeFile(join(directory, `item-${i}.txt`), 'item')),
    writeFile(join(directory, 'article.md'), '## Heading\n\nA paragraph.\n\n'.repeat(120)),
    writeFile(join(directory, 'code.js'), 'console.log("code preview")\n'.repeat(400)),
    writeFile(join(directory, 'document.txt'), 'Line of text\n'.repeat(11000)),
  ])
}

async function atEdge(locator, bottom) {
  await locator.page().waitForFunction(({ node, bottom }) => {
    const end = node.scrollHeight - node.clientHeight
    return end > 0 && Math.abs(node.scrollTop - (bottom ? end : 0)) <= 1
  }, { node: await locator.elementHandle(), bottom })
}

/** Chromium 在按下时发菜单。另模拟松手后才发菜单的浏览器，确保不会漏拦或误吞单击。 */
async function lateMenu(row, dy) {
  await row.evaluate((node, dy) => {
    const { x, y } = node.getBoundingClientRect()
    const options = { bubbles: true, cancelable: true, button: 2, clientX: x + 8, clientY: y + 6 }
    node.dispatchEvent(new MouseEvent('mousedown', { ...options, buttons: 2 }))
    node.dispatchEvent(new MouseEvent('mouseup', { ...options, clientY: y + 6 + dy }))
    node.dispatchEvent(new MouseEvent('contextmenu', options))
  }, dy)
}

export async function checkRightScroll(page, history, rightDrag, twoFingerSwipe) {
  await page.locator('[data-sidebar-right-expand]:visible').click()
  const panel = page.locator('[data-sidebar-right-open]:visible')
  await panel.getByRole('button', { name: /Workspace files/ }).click()
  const filesTab = panel.locator('[data-dockkit-tab]').filter({ hasText: /files/i }).first()
  const files = panel.locator('[data-files-body]:visible').first()
  const preview = panel.locator('[data-textpreview-body]:visible').first()
  await files.getByText('item-79.txt', { exact: true }).waitFor({ state: 'attached' })
  await atEdge(files, false)
  await twoFingerSwipe(110)
  await atEdge(files, true)
  await twoFingerSwipe(-110)
  await atEdge(files, false)

  await files.getByText('code.js', { exact: true }).click()
  const code = preview.locator('[data-code-preview] [data-code-block-content], [data-code-viewer] .cm-scroller')
  await atEdge(code, false)
  await twoFingerSwipe(110)
  await atEdge(code, true)
  await twoFingerSwipe(-110)
  await atEdge(code, false)
  await atEdge(history, true)

  await page.setViewportSize({ width: 1400, height: 860 })
  await filesTab.click()
  await atEdge(files, false)
  const row = files.getByText('item-8.txt', { exact: true })
  const menu = page.getByRole('menu')
  for (const late of [false, true]) {
    if (late) await lateMenu(row, 0)
    else await row.click({ button: 'right' })
    await menu.getByText('Copy file path', { exact: true }).waitFor()
    await page.keyboard.press('Escape')
    await menu.waitFor({ state: 'hidden' })
    const { x, y } = await row.boundingBox()
    if (late) await lateMenu(row, 100)
    else await rightDrag(x + 6, y + 6, 0, 100)
    await atEdge(files, true)
    assert.equal(await menu.count(), 0)
    await rightDrag(x + 6, y + 6, 0, -100)
    await atEdge(files, false)
    assert.equal(await menu.count(), 0)
  }

  await files.getByText('article.md', { exact: true }).click()
  await atEdge(preview, false)
  const { x, y } = await preview.boundingBox()
  await rightDrag(x + 100, y + 300, 0, 100)
  await atEdge(preview, true)
  await rightDrag(x + 100, y + 300, 0, -100)
  await atEdge(preview, false)
  assert.ok(await history.locator('[data-chat-following-tail]').count(), '右栏上拖不应把会话带离底部')

  await filesTab.click()
  await files.getByText('document.txt', { exact: true }).click()
  await preview.locator('[data-textpreview-more]').waitFor({ state: 'attached' })
  const firstEnd = await preview.evaluate(node => node.scrollHeight - node.clientHeight)
  await rightDrag(x + 100, y + 300, 0, 100)
  const pages = preview.locator('[data-textpreview-page]')
  await pages.nth(1).waitFor({ state: 'attached' })
  await preview.locator('[data-textpreview-more]:enabled').waitFor({ state: 'attached' })
  const position = await preview.evaluate(node => ({ top: node.scrollTop, end: node.scrollHeight - node.clientHeight }))
  assert.ok(position.end > firstEnd && Math.abs(position.top - firstEnd) <= 1, JSON.stringify(position))
  assert.equal(await pages.count(), 2)
  await panel.locator('[data-sidebar-right-toggle]').click()
  await panel.waitFor({ state: 'hidden' })
  await page.setViewportSize({ width: 390, height: 760 })
  await atEdge(history, true)
  console.log('右侧工具栏通过。已验证双指和右键、文件行菜单、代码预览、Markdown 和分页落点。')
}

/** 在同一 shell 里两次打印 PID，验证收起和重新展开不会重建进程。 */
export async function checkTerminal(page, history, rightDrag, twoFingerSwipe) {
  const expand = page.getByRole('button', { name: /^展开终端/ })
  const collapse = page.getByRole('button', { name: /^收起终端/ })
  const rows = page.locator('[data-global-screen] .xterm-rows')
  async function readPid(prefix) {
    await expand.click()
    await page.locator('[data-global-screen] textarea:focus:not([readonly])').waitFor({ state: 'attached' })
    await page.keyboard.type(`echo ${prefix}=$$`)
    await page.keyboard.press('Enter')
    const output = new RegExp(prefix + '=(\\d+)')
    await rows.filter({ hasText: output }).waitFor()
    return output.exec(await rows.textContent())[1]
  }
  const pid = await readPid('before')
  await atEdge(history, true)
  for (const mobile of [true, false]) {
    if (!mobile) {
      await page.setViewportSize({ width: 1400, height: 860 })
      assert.equal(await readPid('after'), pid)
      await atEdge(history, true)
    }
    const box = await history.boundingBox()
    await history.evaluate(node => { node.scrollTop -= 800 })
    await history.getByRole('button', { name: 'Back to bottom', exact: true }).waitFor()
    if (mobile) await twoFingerSwipe(105, 0, 165)
    else await rightDrag(box.x + box.width / 2, box.y + 120, 0, 100)
    await atEdge(history, true)
    await collapse.waitFor()
    if (mobile) await twoFingerSwipe(105, 0, 165)
    else {
      // Chromium 在不可展开的耗时行上省略 mousedown。用真实行起拖，覆盖这条输入路径。
      const button = await history.locator('[data-turn-process]:disabled').evaluateAll(nodes => {
        for (const node of nodes) {
          const { x, y, width, height } = node.getBoundingClientRect()
          const point = { x: x + width / 2, y: y + height / 2 }
          if (document.elementFromPoint(point.x, point.y) === node) return point
        }
      })
      assert.ok(button)
      await rightDrag(button.x, button.y, 0, 100)
    }
    await expand.waitFor()
    await atEdge(history, true)
    await history.locator('[data-chat-following-tail]').waitFor()
    assert.equal(await rows.count(), 0)
  }
  console.log('Global Terminal 通过。会话从历史下滑只到底，再下滑收起，重新展开后 shell PID 不变。')
}
