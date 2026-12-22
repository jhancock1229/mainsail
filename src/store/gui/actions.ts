import { ActionTree } from 'vuex'
import { GuiState, GuiStateDashboard, GuiStateDashboardLayoutKey, GuiStateLayoutoption } from '@/store/gui/types'
import { DashboardLayoutState } from '@/plugins/dashboardLayoutState'
import {
    columnLimits,
    getActiveColumnKeys,
    getAllColumnKeys,
    isDashboardViewport,
    mergeUnavailablePanels,
    resolveColumns,
} from '@/plugins/dashboardNamedLayouts'
import { columnCountWrites, dashboardLayoutActions } from '@/store/gui/dashboardLayoutActions'
import { LayoutSaveResult, PlannedWrite, writePlan } from '@/store/gui/layoutSync'
import { shellHomeActions } from '@/store/gui/shellHomeActions'
import { GuiPresetsStatePreset } from '@/store/gui/presets/types'
import { RootState } from '@/store/types'
import { getDefaultState } from './index'
import { excludeKeys, themeDir } from '@/store/variables'
import { deletePath, isRecord } from '@/plugins/helpers'
import { getSocket } from '@/plugins/socket'
import { toast } from '@/plugins/toast'
import i18n from '@/plugins/i18n'

// Settings that Moonraker keeps in a namespace of their own, not under a key of the mainsail namespace. Backup, restore and
// reset read and write each of them as a whole namespace.
const ownNamespaces = ['maintenance', 'timelapse', 'webcams']

export const actions: ActionTree<GuiState, RootState> = {
    reset({ commit, dispatch }) {
        commit('reset')

        dispatch('console/reset')
        dispatch('gcodehistory/reset')
        dispatch('macros/reset')
        dispatch('presets/reset')
        dispatch('webcams/reset')
    },

    init() {
        window.console.debug('init gui')
        getSocket().emit('server.database.get_item', { namespace: 'mainsail' }, { action: 'gui/initStore' })
    },

    async initStore({ commit, dispatch, rootGetters, rootState }, payload) {
        const baseUrl = rootGetters['socket/getUrl'] + '/server/database/item'
        const mainsailUrl = baseUrl + '?namespace=mainsail'

        if ('remoteprinters' in payload.value) {
            if (rootState.instancesDB === 'moonraker')
                dispatch('remoteprinters/initStore', payload.value.remoteprinters.printers)
            delete payload.value.remoteprinters
        }

        // delete currentPath if exists
        if (payload.value?.view?.gcodefiles?.currentPath) {
            window.console.debug('remove currentPath from gui namespace')
            await fetch(mainsailUrl + '&key=view.gcodefiles.currentPath', { method: 'DELETE' })
        }

        // delete currentPath if exists
        if (payload.value?.view?.configfiles?.currentPath) {
            window.console.debug('remove currentPath from gui namespace')
            await fetch(mainsailUrl + '&key=view.configfiles.currentPath', { method: 'DELETE' })
        }

        //update cooldownGcode from V2.0.1 to V2.1.0
        if ('cooldownGcode' in payload.value) {
            window.console.debug('update cooldownGcode to new namespace')
            dispatch('saveSetting', { name: 'presets.cooldownGcode', value: payload.value.cooldownGcode })

            await fetch(mainsailUrl + '&key=cooldownGcode', { method: 'DELETE' })
            delete payload.value.cooldownGcode
        }

        //update presets from V2.0.1 to V2.1.0
        if ('presets' in payload.value && Array.isArray(payload.value.presets)) {
            window.console.debug('update presets to new namespace')

            payload.value.presets.forEach((preset: GuiPresetsStatePreset) => {
                dispatch('presets/store', { values: preset })
            })

            delete payload.value.presets
        }

        //update nonExpandPanels from V2.1.x to V2.2.0
        if (
            'dashboard' in payload.value &&
            'nonExpandPanels' in payload.value.dashboard &&
            Array.isArray(payload.value.dashboard.nonExpandPanels)
        ) {
            await fetch(mainsailUrl + '&key=dashboard.nonExpandPanels', { method: 'DELETE' })
            dispatch('saveSetting', {
                name: 'dashboard.nonExpandPanels.widescreen',
                value: payload.value.dashboard.nonExpandPanels,
            })
            delete payload.value.dashboard.nonExpandPanels
        }

        //update tools to temperatures panel from V2.1.x to V2.2.0
        if ('dashboard' in payload.value) {
            const dashboard = payload.value.dashboard as GuiStateDashboard
            const layouts: GuiStateDashboardLayoutKey[] = [
                'mobileLayout',
                'tabletLayout1',
                'tabletLayout2',
                'desktopLayout1',
                'desktopLayout2',
                'widescreenLayout1',
                'widescreenLayout2',
                'widescreenLayout3',
            ]

            layouts.forEach((layout) => {
                if (layout in dashboard) {
                    const layoutArray = dashboard[layout] as GuiStateLayoutoption[]
                    const index = layoutArray.findIndex((entry) => entry.name === 'tools')

                    if (index !== -1) {
                        layoutArray[index].name = 'temperature'

                        dispatch('saveSetting', {
                            name: 'dashboard.' + layout,
                            value: layoutArray,
                        })
                    }
                }
            })
        }

        await commit('setData', payload.value)
        await dispatch('socket/removeInitModule', 'gui/init', { root: true })
    },

    /*
     * Create mainsail namespace in moonraker DB and fill in default values
     */
    async initDb({ dispatch, rootGetters }) {
        const baseUrl = rootGetters['socket/getUrl'] + '/server/database/item'

        const urlDefault =
            rootGetters['socket/getUrl'] + '/server/files/config/' + themeDir + '/default.json?time=' + Date.now()
        const responseDefault = await fetch(urlDefault)
        let defaults: Record<string, unknown> & { error?: { code?: number } } = {}
        if (responseDefault) {
            defaults = await responseDefault.json()
            if (defaults.error?.code === 404) defaults = {}
        }

        for (const key in defaults) {
            const namespaceDefaults = defaults[key]

            if (['webcams', 'timelapse'].includes(key) && isRecord(namespaceDefaults)) {
                for (const key2 of Object.keys(namespaceDefaults)) {
                    await fetch(baseUrl, {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                        },
                        body: JSON.stringify({
                            namespace: key,
                            key: key2,
                            value: namespaceDefaults[key2],
                        }),
                    })
                }
            } else {
                await fetch(baseUrl, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({
                        namespace: 'mainsail',
                        key: key,
                        value: namespaceDefaults,
                    }),
                })
            }
        }

        await fetch(baseUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                namespace: 'mainsail',
                key: 'initVersion',
                value: rootGetters['getVersion'],
            }),
        })

        dispatch('init')
    },

    saveSetting({ commit }, payload) {
        commit('saveSetting', payload)
        if (excludeKeys.includes(payload.name)) return

        getSocket().emit('server.database.post_item', {
            namespace: 'mainsail',
            key: payload.name,
            value: payload.value,
        })
    },

    updateSettings(_, payload) {
        const keyName = payload.keyName
        let newState = payload.newVal
        if (
            'value' in payload &&
            keyName in payload.value &&
            typeof payload.value[keyName] !== 'string' &&
            !Array.isArray(payload.value[keyName])
        )
            newState = Object.assign(payload.value[keyName], { ...newState })

        getSocket().emit('server.database.post_item', { namespace: 'mainsail', key: keyName, value: newState })
    },

    setGcodefilesMetadata({ commit, dispatch, state }, data) {
        commit('setGcodefilesMetadata', data)
        dispatch('updateSettings', {
            keyName: 'view.gcodefiles.hideMetadataColumns',
            newVal: state.view.gcodefiles.hideMetadataColumns,
        })
    },

    setGcodefilesShowHiddenFiles({ commit, dispatch, state }, data) {
        commit('setGcodefilesShowHiddenFiles', data)
        dispatch('updateSettings', {
            keyName: 'view.gcodefiles.showHiddenFiles',
            newVal: state.view.gcodefiles.showHiddenFiles,
        })
    },

    setCurrentWebcam({ commit, dispatch, state }, payload) {
        commit('setCurrentWebcam', payload)
        dispatch('updateSettings', {
            keyName: 'view.webcam.currentCam',
            newVal: state.view.webcam.currentCam,
        })
    },

    setTempchartDatasetAdditionalSensorSetting({ commit, dispatch, state }, payload) {
        commit('setTempchartDatasetAdditionalSensorSetting', payload)
        dispatch('updateSettings', {
            keyName: 'view.tempchart',
            newVal: state.view.tempchart,
        })
    },

    async resetMoonrakerDB({ rootGetters }, payload) {
        const baseUrl = rootGetters['socket/getUrl'] + '/server/database/item'

        const urlDefault =
            rootGetters['socket/getUrl'] + '/server/files/config/' + themeDir + '/default.json?time=' + Date.now()

        let defaults: Record<string, unknown> = {}
        try {
            defaults = await fetch(urlDefault).then((result) => result.json())
        } catch (error) {
            window.console.error('Error while fetching/parsing default.json', error)
        }

        for (const key of payload) {
            if (ownNamespaces.includes(key)) {
                const url = baseUrl + '?namespace=' + key

                const response = await fetch(url)
                const objects = await response.json()
                if (objects?.result?.value) {
                    for (const item of Object.keys(objects?.result?.value)) {
                        await fetch(url + '&key=' + item, { method: 'DELETE' })
                    }
                }

                if (key in defaults) {
                    const namespaceDefaults = defaults[key]
                    if (isRecord(namespaceDefaults)) {
                        for (const key2 of Object.keys(namespaceDefaults)) {
                            await fetch(baseUrl, {
                                method: 'POST',
                                headers: {
                                    'Content-Type': 'application/json',
                                },
                                body: JSON.stringify({
                                    namespace: key,
                                    key: key2,
                                    value: namespaceDefaults[key2],
                                }),
                            })
                        }
                    }
                }
            } else if (key === 'history_jobs') {
                await fetch(rootGetters['socket/getUrl'] + '/server/history/job?all=true', { method: 'DELETE' })
            } else if (key === 'history_totals') {
                await fetch(rootGetters['socket/getUrl'] + '/server/history/reset_totals', { method: 'POST' })
            } else {
                await fetch(rootGetters['socket/getUrl'] + '/server/database/item?namespace=mainsail&key=' + key, {
                    method: 'DELETE',
                })

                if (key in defaults) {
                    await fetch(baseUrl, {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                        },
                        body: JSON.stringify({
                            namespace: 'mainsail',
                            key: key,
                            value: defaults[key],
                        }),
                    })
                }
            }
        }

        window.location.reload()
    },

    async backupMoonrakerDB({ rootGetters }, payload) {
        const backup: Record<string, Record<string, unknown>> = {}

        const responseMainsail = await fetch(rootGetters['socket/getUrl'] + '/server/database/item?namespace=mainsail')
        const objectsMainsail = await responseMainsail.json()
        const mainsailDb = (objectsMainsail?.result?.value ?? {}) as Record<string, unknown>

        for (const key of payload) {
            if (ownNamespaces.includes(key)) {
                const url = rootGetters['socket/getUrl'] + '/server/database/item?namespace=' + key

                const response = await fetch(url)
                const objects = await response.json()
                if (isRecord(objects?.result?.value)) backup[key] = { ...objects?.result?.value }
            } else {
                const mainsailValue = mainsailDb[key]
                if (!isRecord(mainsailValue)) continue

                backup[key] = { ...mainsailValue }

                excludeKeys
                    .filter((excludeKey) => excludeKey.startsWith(key + '.'))
                    .forEach((excludeKey) => {
                        deletePath(backup[key], excludeKey.substring(key.length + 1))
                    })
            }
        }

        const element = document.createElement('a')
        element.setAttribute('href', 'data:text/plain;charset=utf-8,' + encodeURIComponent(JSON.stringify(backup)))
        element.setAttribute('download', 'backup-mainsail.json')
        element.style.display = 'none'
        document.body.appendChild(element)
        element.click()

        document.body.removeChild(element)
    },

    async restoreMoonrakerDB({ rootGetters }, { dbCheckboxes, restoreObjects }) {
        const invalid = dbCheckboxes.filter((name: string) => !isRecord(restoreObjects[name]))
        if (invalid.length > 0) {
            toast.error(
                i18n.global.t('Settings.GeneralTab.RestoreInvalid', { sections: invalid.join(', ') }).toString()
            )
            return
        }

        const baseUrl = rootGetters['socket/getUrl'] + '/server/database/item'
        const request = async (url: string, init?: RequestInit) => {
            const response = await fetch(url, init)
            if (!response.ok) throw new Error(`HTTP ${response.status}`)
            return response.json()
        }
        const post = (namespace: string, key: string, value: unknown) =>
            request(baseUrl, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ namespace, key, value }),
            })

        let [section] = dbCheckboxes
        try {
            const { result } = await request(rootGetters['socket/getUrl'] + '/server/database/list')
            const staleItems: [string, string][] = []

            for (section of dbCheckboxes) {
                const values = restoreObjects[section]
                if (!ownNamespaces.includes(section)) {
                    await post('mainsail', section, values)
                    continue
                }

                if (result.namespaces.includes(section)) {
                    const existing = await request(`${baseUrl}?namespace=${section}`)
                    for (const key of Object.keys(existing.result.value)) {
                        if (!(key in values)) staleItems.push([section, key])
                    }
                }
                for (const key of Object.keys(values)) await post(section, key, values[key])
            }

            // last, so a failed write loses nothing (a POST replaces an existing item)
            for (const [namespace, key] of staleItems) {
                section = namespace
                await request(`${baseUrl}?namespace=${namespace}&key=${key}`, { method: 'DELETE' })
            }
        } catch (error) {
            window.console.error('Restore failed', error)
            toast.error(i18n.global.t('Settings.GeneralTab.RestoreFailed', { section }).toString())
            return
        }

        window.location.reload()
    },

    setHistoryColumns({ commit, dispatch, state }, data) {
        commit('setHistoryColumns', data)
        dispatch('updateSettings', {
            keyName: 'view.history',
            newVal: state.view.history,
        })
    },

    toggleStatusInHistoryList({ commit, dispatch, state }, name) {
        const array: string[] = [...state.view.history.hidePrintStatus]
        const index = array.indexOf(name)

        if (index === -1) array.push(name)
        else array.splice(index, 1)

        commit('setHistoryHidePrintStatus', array)

        dispatch('updateSettings', {
            keyName: 'view.history.hidePrintStatus',
            newVal: array,
        })
    },

    saveExpandPanel({ commit, dispatch, state }, payload) {
        if (!payload.value) commit('addClosePanel', { name: payload.name, viewport: payload.viewport })
        else commit('removeClosePanel', { name: payload.name, viewport: payload.viewport })

        dispatch('updateSettings', {
            keyName: `dashboard.nonExpandPanels.${payload.viewport}`,
            newVal: state.dashboard.nonExpandPanels[payload.viewport],
        })
    },

    // The edits below are named by editDashboardLayout, which runs them in the queue. They return the planned writes as one
    // acknowledged operation, so an edit that a write did not reach the server is reported, and not shown as saved.
    saveStateLayout(
        context,
        payload: { layoutState: DashboardLayoutState; viewport: string; column: number; value: GuiStateLayoutoption[] }
    ): Promise<LayoutSaveResult> {
        const { state, getters } = context
        const layoutName = payload.column ? `${payload.viewport}Layout${payload.column}` : `${payload.viewport}Layout`
        const shown = getters['getPanels'](
            payload.viewport,
            payload.column,
            false,
            payload.layoutState
        ) as GuiStateLayoutoption[]
        const edited = mergeUnavailablePanels(
            getters['getDashboardLayout'](layoutName, payload.layoutState),
            shown.map((panel) => panel.name),
            payload.value
        )

        if (payload.layoutState === 'idle')
            return writePlan(context, [{ name: `dashboard.${layoutName}`, value: edited }])

        const writes: PlannedWrite[] = []
        const customLayouts = (state.dashboard.stateLayouts?.[payload.layoutState] ?? {}) as Record<string, unknown>
        getActiveColumnKeys(payload.viewport, state.dashboard.columns).forEach((layoutKey) => {
            let value = edited
            if (layoutKey !== layoutName) {
                if (Array.isArray(customLayouts[layoutKey])) return

                value = getters['getDashboardLayout'](layoutKey, payload.layoutState)
            }

            writes.push({ name: `dashboard.stateLayouts.${payload.layoutState}.${layoutKey}`, value })
        })

        return writePlan(context, writes)
    },

    resetStateLayout(
        context,
        payload: { layoutState: DashboardLayoutState; viewport: string }
    ): Promise<LayoutSaveResult> {
        const { state } = context
        const layoutState = payload.layoutState
        const writes: PlannedWrite[] = []

        if (layoutState === 'idle' && isDashboardViewport(payload.viewport)) {
            const count = resolveColumns(payload.viewport, { count: columnLimits[payload.viewport].default }).count
            const current = resolveColumns(payload.viewport, state.dashboard.columns?.[payload.viewport])
            if (count !== current.count) writes.push(...columnCountWrites(state, payload.viewport, count))
            if (state.dashboard.columns?.[payload.viewport] !== undefined) {
                writes.push({ name: `dashboard.columns.${payload.viewport}` })
            }
        }

        ;(getAllColumnKeys(payload.viewport) as GuiStateDashboardLayoutKey[]).forEach((layoutKey) => {
            if (layoutState === 'idle') {
                writes.push({ name: 'dashboard.' + layoutKey, value: getDefaultState().dashboard[layoutKey] })
                return
            }

            if (!Array.isArray(state.dashboard.stateLayouts?.[layoutState]?.[layoutKey])) return

            writes.push({ name: `dashboard.stateLayouts.${layoutState}.${layoutKey}` })
        })

        return writePlan(context, writes)
    },

    ...dashboardLayoutActions,
    ...shellHomeActions,

    removeKioskPin({ commit }) {
        commit('saveSetting', { name: 'kiosk.pin', value: null })
        getSocket().emit('server.database.delete_item', { namespace: 'mainsail', key: 'kiosk.pin' })
    },

    updateGcodeviewerCache({ dispatch, state }, payload) {
        const klipperCache = state.gcodeViewer.klipperCache as Record<string, unknown>
        const payloadCache = payload as Record<string, unknown>

        Object.keys(payloadCache).forEach((key) => {
            const value = payloadCache[key]
            const oldValue = key in klipperCache ? klipperCache[key] : null

            if (JSON.stringify(value) !== JSON.stringify(oldValue))
                dispatch('saveSetting', { name: `gcodeViewer.klipperCache.${key}`, value })
        })
    },

    announcementDismissFlag(_, payload) {
        window.console.log(payload)
    },

    setChartDatasetStatus(
        { commit, dispatch, state },
        payload: { objectName: string; dataset: string; value: boolean }
    ) {
        commit('setChartDatasetStatus', payload)

        dispatch('updateSettings', {
            keyName: 'view.tempchart.datasetSettings',
            newVal: state.view.tempchart.datasetSettings,
        })
    },

    setDatasetAdditionalSensorStatus(
        { commit, dispatch, state },
        payload: { objectName: string; dataset: string; value: boolean }
    ) {
        commit('setDatasetAdditionalSensorStatus', payload)

        dispatch('updateSettings', {
            keyName: 'view.tempchart.datasetSettings',
            newVal: state.view.tempchart.datasetSettings,
        })
    },

    setChartColor({ commit, dispatch, state }, payload: { objectName: string; value: boolean }) {
        commit('setChartDatasetStatus', {
            objectName: payload.objectName,
            dataset: 'color',
            value: payload.value,
        })

        dispatch('updateSettings', {
            keyName: 'view.tempchart.datasetSettings',
            newVal: state.view.tempchart.datasetSettings,
        })
    },
}
