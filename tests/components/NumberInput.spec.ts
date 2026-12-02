// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import NumberInput from '@/components/inputs/NumberInput.vue'
import MoveToInput from '@/components/inputs/MoveToInput.vue'
import { mountComponent } from '../setup/mount'

// Vuetify is not installed in unit tests: the text field is a plain input
const VTextField = defineComponent({
    props: { modelValue: { type: [String, Number], default: '' } },
    emits: ['update:modelValue'],
    setup(props, { emit }) {
        return () =>
            h('input', {
                value: props.modelValue,
                onInput: (event: Event) => emit('update:modelValue', (event.target as HTMLInputElement).value),
            })
    },
})

const global = {
    stubs: { VTextField, VIcon: true, VBtn: true },
    mocks: { $store: { state: {}, getters: {} }, $t: (key: string) => key },
}

describe('number inputs submit once on Enter', () => {
    afterEach(() => {
        document.body.innerHTML = ''
    })

    // Without `emits`, Vue 3 also binds the parent's @submit to the root <form> as a native listener, so Enter sent
    // the payload and then the SubmitEvent (`SET_VELOCITY_LIMIT undefined=undefined`)
    it('NumberInput emits the payload, and the parent never gets the SubmitEvent', async () => {
        const onSubmit = vi.fn()
        const wrapper = mountComponent(NumberInput, {
            props: { label: 'Velocity', param: 'VELOCITY', target: 300, min: 1, max: null, dec: 0, onSubmit },
            global,
            attachTo: document.body,
        })

        await wrapper.find('input').setValue('321')
        await wrapper.find('form').trigger('submit')

        expect(onSubmit.mock.calls).toEqual([[{ name: 'VELOCITY', value: 321 }]])
    })

    it('MoveToInput emits submit once', async () => {
        const onSubmit = vi.fn()
        const wrapper = mountComponent(MoveToInput, {
            props: { modelValue: '12', currentPos: '0', onSubmit },
            global,
            attachTo: document.body,
        })

        await wrapper.find('form').trigger('submit')

        expect(onSubmit).toHaveBeenCalledTimes(1)
        expect(onSubmit.mock.calls[0]).toEqual([])
    })
})
