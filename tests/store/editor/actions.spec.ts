// @vitest-environment jsdom
import axios from 'axios'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { actions } from '@/store/editor/actions'
import { kioskSession, setKioskGrant } from '@/plugins/kioskSession'

vi.mock('axios', () => ({
    default: { get: vi.fn(), CancelToken: { source: vi.fn() } },
}))

vi.mock('@/plugins/i18n', () => ({
    default: { t: (key: string) => ({ toString: () => key }) },
}))

vi.mock('@/plugins/kioskGuard', () => ({
    authorizeKiosk: vi.fn(() => true),
}))

type AnyFn = (...args: unknown[]) => unknown

const openFile = actions.openFile as unknown as AnyFn
const sourceToken = () => ({ token: {}, cancel: vi.fn() })

const context = (cancelToken: unknown = null) => ({
    state: { cancelToken, filename: '', fileroot: '', filepath: '', permissions: null },
    commit: vi.fn(),
    dispatch: vi.fn(),
    rootGetters: { 'socket/getUrl': 'http://printer.local' },
})

const payload = { root: 'gcodes', path: '', filename: 'benchy.gcode', size: 10, permissions: 'rw' }

describe('editor openFile', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        setKioskGrant('editor', null)
    })

    it('ends the config grant when the download fails, and does not throw', async () => {
        const source = sourceToken()
        vi.mocked(axios.CancelToken.source).mockReturnValue(source as never)
        vi.mocked(axios.get).mockImplementation(() => {
            // the grant of a config load is in place while the file is requested
            setKioskGrant('editor', 'configEdit')
            return Promise.reject(new Error('network down'))
        })
        const ctx = context()

        await expect(openFile(ctx, { ...payload, root: 'config' })).resolves.toBeUndefined()
        await new Promise((done) => setTimeout(done, 0))

        expect(kioskSession.grants.editor).toBeNull()
        expect(ctx.commit).not.toHaveBeenCalledWith('openFile', expect.anything())
        expect(ctx.commit).toHaveBeenCalledWith('updateLoaderState', true)
    })

    it('keeps the grant of a newer load when an older one fails', async () => {
        const older = sourceToken()
        vi.mocked(axios.CancelToken.source).mockReturnValue(older as never)
        vi.mocked(axios.get).mockImplementation(() => {
            setKioskGrant('editor', 'configEdit')
            return Promise.reject(new Error('cancelled'))
        })
        // the store already holds a newer load's token, so this older load was superseded
        const ctx = context(sourceToken())

        await openFile(ctx, payload)
        await new Promise((done) => setTimeout(done, 0))

        expect(kioskSession.grants.editor).toBe('configEdit')
    })
})
