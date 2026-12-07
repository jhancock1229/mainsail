import { beforeEach, describe, expect, it, vi } from 'vitest'

const api = { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() }
const useToast = vi.fn(() => api)
vi.mock('vue-toast-notification', () => ({ useToast }))

describe('toast seam', () => {
    beforeEach(() => {
        vi.resetModules()
        useToast.mockClear()
        Object.values(api).forEach((fn) => fn.mockClear())
    })

    it('forwards each call to the toast plugin with its options', async () => {
        const { toast } = await import('@/plugins/toast')

        toast.success('saved')
        toast.error('failed', { duration: 1000 })
        toast.info('note')
        toast.warning('careful')

        expect(api.success).toHaveBeenCalledWith('saved', undefined)
        expect(api.error).toHaveBeenCalledWith('failed', { duration: 1000 })
        expect(api.info).toHaveBeenCalledWith('note', undefined)
        expect(api.warning).toHaveBeenCalledWith('careful', undefined)
    })

    it('creates the toast instance on first use, once, with the app duration', async () => {
        const { toast } = await import('@/plugins/toast')
        expect(useToast).not.toHaveBeenCalled()

        toast.error('one')
        toast.error('two')

        expect(useToast).toHaveBeenCalledTimes(1)
        expect(useToast).toHaveBeenCalledWith({ duration: 3000 })
    })
})
