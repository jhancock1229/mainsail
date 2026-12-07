// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp } from 'vue'

const api = { open: vi.fn(), clear: vi.fn() }
const useToast = vi.fn(() => api)
vi.mock('vue-toast-notification', () => ({ useToast }))

const payload = '<img src=x onerror="window.__toastXss = 1">.gcode'
const escaped = '&lt;img src=x onerror=&quot;window.__toastXss = 1&quot;&gt;.gcode'

describe('toast seam', () => {
    beforeEach(() => {
        vi.resetModules()
        useToast.mockClear()
        Object.values(api).forEach((fn) => fn.mockClear())
    })

    it('forwards each call to the toast plugin with its type and options', async () => {
        const { toast } = await import('@/plugins/toast')

        toast.success('saved')
        toast.error('failed', { duration: 1000 })
        toast.info('note')
        toast.warning('careful')

        expect(api.open).toHaveBeenNthCalledWith(1, { type: 'success', message: 'saved' })
        expect(api.open).toHaveBeenNthCalledWith(2, { type: 'error', message: 'failed', duration: 1000 })
        expect(api.open).toHaveBeenNthCalledWith(3, { type: 'info', message: 'note' })
        expect(api.open).toHaveBeenNthCalledWith(4, { type: 'warning', message: 'careful' })
    })

    it('creates the toast instance on first use, once, with the app duration', async () => {
        const { toast } = await import('@/plugins/toast')
        expect(useToast).not.toHaveBeenCalled()

        toast.error('one')
        toast.error('two')

        expect(useToast).toHaveBeenCalledTimes(1)
        expect(useToast).toHaveBeenCalledWith({ duration: 3000 })
    })

    it('escapes plain text messages, such as file names and server errors', async () => {
        const { toast, createSafeToast } = await import('@/plugins/toast')

        toast.success(payload)
        createSafeToast().error(payload)
        createSafeToast().open(payload)

        for (const [options] of api.open.mock.calls) expect(options.message).toBe(escaped)
    })

    it('keeps the line breaks of a plain text message, and shows entities and brackets as typed', async () => {
        const { toast } = await import('@/plugins/toast')

        toast.error("Extrude below minimum temp\nSee the 'min_extrude_temp' option")
        toast.error('X<0 & Y>300 &amp;')

        expect(api.open.mock.calls.map(([options]) => options.message)).toEqual([
            'Extrude below minimum temp<br>See the &#39;min_extrude_temp&#39; option',
            'X&lt;0 &amp; Y&gt;300 &amp;amp;',
        ])
    })

    it('sanitises a message that is meant to be HTML and keeps its formatting', async () => {
        const { createSafeToast } = await import('@/plugins/toast')

        createSafeToast().open({ message: `<strong>Title</strong><br />${payload}<script>alert(1)</script>` })

        const message = api.open.mock.calls[0][0].message
        expect(message).toBe('<strong>Title</strong><br>.gcode')
        expect(message).not.toContain('onerror')
        expect(message).not.toContain('script')
    })

    it('installs the wrapper as $toast and provides it', async () => {
        const { SafeToastPlugin } = await import('@/plugins/toast')
        const app = createApp({ render: () => null })
        app.use(SafeToastPlugin, { duration: 3000 })

        expect(useToast).toHaveBeenCalledWith({ duration: 3000 })
        app.config.globalProperties.$toast.info(payload)
        expect(api.open).toHaveBeenCalledWith({ type: 'info', message: escaped })
    })
})
