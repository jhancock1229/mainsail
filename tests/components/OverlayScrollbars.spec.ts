// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import OverlayScrollbars from '@/components/ui/OverlayScrollbars.vue'
import { mountComponent } from '../setup/mount'
import {
    mapOverlayScrollbarsOptions,
    overlayScrollbarsDefaults,
    resolveScrollOffset,
} from '@/plugins/overlayScrollbars'

describe('overlayScrollbars options', () => {
    it('applies the defaults main.ts used to set', () => {
        expect(overlayScrollbarsDefaults(false).scrollbars).toEqual({
            theme: 'os-theme-light',
            visibility: 'auto',
            autoHide: 'move',
        })
        expect(overlayScrollbarsDefaults(true).scrollbars?.autoHide).toBe('scroll')
    })

    it('maps overflowBehavior to overflow and keeps the defaults', () => {
        const options = mapOverlayScrollbarsOptions({ overflowBehavior: { x: 'hidden' } }, false)

        expect(options.overflow).toEqual({ x: 'hidden' })
        expect(options).not.toHaveProperty('overflowBehavior')
        expect(options.scrollbars?.theme).toBe('os-theme-light')
    })

    it('lets per-use scrollbar options override the defaults', () => {
        const options = mapOverlayScrollbarsOptions({ scrollbars: { autoHide: 'never' } }, false)

        expect(options.scrollbars).toMatchObject({ autoHide: 'never', theme: 'os-theme-light', visibility: 'auto' })
    })

    it('resolves percentages and pixels', () => {
        expect(resolveScrollOffset('0%', 500)).toBe(0)
        expect(resolveScrollOffset('100%', 500)).toBe(500)
        expect(resolveScrollOffset('50%', 500)).toBe(250)
        expect(resolveScrollOffset(20, 500)).toBe(20)
    })
})

describe('OverlayScrollbars component', () => {
    afterEach(() => {
        document.body.innerHTML = ''
        vi.restoreAllMocks()
    })

    const mount = () => {
        const host = document.createElement('div')
        document.body.appendChild(host)
        const wrapper = mountComponent(OverlayScrollbars, {
            slots: { default: '<p class="content">hello</p>' },
            attachTo: host,
        })

        return wrapper.vm as unknown as {
            $el: HTMLElement
            viewport(): HTMLElement | null
            scrollTo(t: { y?: string | number }): void
        }
    }

    it('initialises overlayscrollbars on the host and exposes the viewport', () => {
        const os = mount()
        const viewport = os.viewport()

        expect(os.$el.hasAttribute('data-overlayscrollbars')).toBe(true)
        expect(viewport).not.toBeNull()
        expect(viewport?.hasAttribute('data-overlayscrollbars-viewport')).toBe(true)
        expect(viewport?.querySelector('.content')?.textContent).toBe('hello')
    })

    it('scrollTo moves the viewport by percentage', () => {
        const os = mount()
        const viewport = os.viewport() as HTMLElement
        Object.defineProperty(viewport, 'scrollHeight', { configurable: true, value: 1000 })
        Object.defineProperty(viewport, 'clientHeight', { configurable: true, value: 400 })

        os.scrollTo({ y: '100%' })
        expect(viewport.scrollTop).toBe(600)
        os.scrollTo({ y: '0%' })
        expect(viewport.scrollTop).toBe(0)
    })
})
