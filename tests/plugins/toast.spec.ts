import { afterEach, describe, expect, it, vi } from 'vitest'
import Vue from 'vue'
import type { ToastApi } from 'vue-toast-notification'
import { toast } from '@/plugins/toast'

type Target = { $toast?: Partial<ToastApi> }

describe('toast seam', () => {
    afterEach(() => {
        delete (Vue as unknown as Target).$toast
    })

    it('forwards each call to the toast plugin with its options', () => {
        const api = { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() }
        ;(Vue as unknown as Target).$toast = api

        toast.success('saved')
        toast.error('failed', { message: '', duration: 1000 })
        toast.info('note')
        toast.warning('careful')

        expect(api.success).toHaveBeenCalledWith('saved', undefined)
        expect(api.error).toHaveBeenCalledWith('failed', { message: '', duration: 1000 })
        expect(api.info).toHaveBeenCalledWith('note', undefined)
        expect(api.warning).toHaveBeenCalledWith('careful', undefined)
    })

    it('resolves the plugin at call time, so it can be imported before the plugin is installed', () => {
        const first = { error: vi.fn() }
        const second = { error: vi.fn() }

        ;(Vue as unknown as Target).$toast = first
        toast.error('one')
        ;(Vue as unknown as Target).$toast = second
        toast.error('two')

        expect(first.error).toHaveBeenCalledWith('one', undefined)
        expect(second.error).toHaveBeenCalledWith('two', undefined)
    })
})
