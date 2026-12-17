import {
  type MockInstance,
  afterEach,
  beforeEach,
  describe,
  expect,
  test,
  vi
} from 'vitest'
import { effectScope } from 'vue'

import useCopyRichText from './useCopyRichText'

function createElement(html: string) {
  const el = document.createElement('div')
  el.innerHTML = html
  document.body.append(el)
  return el
}

async function readClipboardItem(item: ClipboardItem, type: string) {
  return (await item.getType(type)).text()
}

describe('isSupported', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.resetModules()
  })

  async function importIsSupported() {
    vi.resetModules()
    return (await import('./useCopyRichText')).default().isSupported
  }

  test('supported when ClipboardItem and clipboard.write exist', async () => {
    expect(await importIsSupported()).toBe(true)
  })

  test('not supported without ClipboardItem', async () => {
    vi.stubGlobal('ClipboardItem', undefined)
    expect(await importIsSupported()).toBe(false)
  })

  test('not supported without navigator.clipboard', async () => {
    vi.stubGlobal('navigator', { ...navigator, clipboard: undefined })
    expect(await importIsSupported()).toBe(false)
  })

  test('not supported when HTML is not a supported type', async () => {
    const supports = vi.fn((type: string) => type !== 'text/html')
    vi.stubGlobal(
      'ClipboardItem',
      class extends ClipboardItem {
        static supports = supports
      }
    )
    expect(await importIsSupported()).toBe(false)
    expect(supports).toHaveBeenCalledWith('text/html')
  })
})

describe('copy', () => {
  let write: MockInstance<Clipboard['write']>

  beforeEach(() => {
    vi.useFakeTimers()
    write = vi.spyOn(navigator.clipboard, 'write').mockResolvedValue()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    document.body.innerHTML = ''
  })

  function getWrittenItem() {
    expect(write).toHaveBeenCalledTimes(1)
    const [items] = write.mock.calls[0]
    expect(items).toHaveLength(1)
    return items[0]
  }

  test('writes HTML and plain text', async () => {
    const el = createElement('<h1>Title</h1><p>Some <strong>text</strong></p>')
    await useCopyRichText().copy(el)
    const item = getWrittenItem()
    expect(item.types).toEqual(['text/html', 'text/plain'])
    expect(await readClipboardItem(item, 'text/html')).toBe(
      '<h1>Title</h1><p>Some <strong>text</strong></p>'
    )
    expect(await readClipboardItem(item, 'text/plain')).toContain('Title')
  })

  test('strips classes, styles and data attributes', async () => {
    const el = createElement(
      '<p class="mt-4" style="color: red" data-v-1234 data-value="x" title="keep">Text</p>'
    )
    await useCopyRichText().copy(el)
    expect(await readClipboardItem(getWrittenItem(), 'text/html')).toBe(
      '<p title="keep">Text</p>'
    )
  })

  test('removes buttons, icons and print hidden elements', async () => {
    const el = createElement(
      '<h2>Title<i class="v-icon mdi-alert"></i></h2>' +
        '<button>Click</button>' +
        '<div class="d-print-none">Hidden</div>' +
        '<p>Kept</p>'
    )
    await useCopyRichText().copy(el)
    expect(await readClipboardItem(getWrittenItem(), 'text/html')).toBe(
      '<h2>Title</h2><p>Kept</p>'
    )
  })

  test('custom exclude selector', async () => {
    const el = createElement('<p>Kept</p><aside>Gone</aside><button>Kept</button>')
    await useCopyRichText({ exclude: 'aside' }).copy(el)
    expect(await readClipboardItem(getWrittenItem(), 'text/html')).toBe(
      '<p>Kept</p><button>Kept</button>'
    )
  })

  test('does not modify the original element', async () => {
    const html = '<p class="mt-4">Text</p><button>Click</button>'
    const el = createElement(html)
    await useCopyRichText().copy(el)
    expect(el.innerHTML).toBe(html)
  })

  test('copied flag resets after a while', async () => {
    const { copied, copy } = useCopyRichText()
    expect(copied.value).toBe(false)
    await copy(createElement('<p>Text</p>'))
    expect(copied.value).toBe(true)
    vi.advanceTimersByTime(1_999)
    expect(copied.value).toBe(true)
    vi.advanceTimersByTime(1)
    expect(copied.value).toBe(false)
  })

  test('copying again restarts the copied timer', async () => {
    const { copied, copy } = useCopyRichText()
    const el = createElement('<p>Text</p>')
    await copy(el)
    vi.advanceTimersByTime(1_500)
    await copy(el)
    vi.advanceTimersByTime(1_500)
    expect(copied.value).toBe(true)
    vi.advanceTimersByTime(500)
    expect(copied.value).toBe(false)
  })

  test('rejects and leaves copied unset when writing fails', async () => {
    write.mockRejectedValue(new DOMException('Denied', 'NotAllowedError'))
    const { copied, copy } = useCopyRichText()
    await expect(copy(createElement('<p>Text</p>'))).rejects.toThrow('Denied')
    expect(copied.value).toBe(false)
  })

  test('disposing the scope clears the copied timer', async () => {
    const clearSpy = vi.spyOn(globalThis, 'clearTimeout')
    const scope = effectScope()
    const { copied, copy } = scope.run(() => useCopyRichText())!
    await copy(createElement('<p>Text</p>'))
    clearSpy.mockClear()
    scope.stop()
    expect(clearSpy).toHaveBeenCalledTimes(1)
    vi.runAllTimers()
    // Timer was cleared, so the flag never resets
    expect(copied.value).toBe(true)
  })
})
