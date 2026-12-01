import { describe, expect, it } from 'vitest'
import BedmeshMixin from '@/components/mixins/bedmesh'

const withMesh = (bed_mesh: unknown) => {
    const vm = new BedmeshMixin()
    Object.defineProperty(vm, '$store', { value: { state: { printer: { bed_mesh } } } })

    return vm
}

describe('bedmesh mixin is_active', () => {
    it('is false when the printer has no bed_mesh object', () => {
        expect(withMesh(undefined).is_active).toBe(false)
    })

    it('is false for an empty profile name and zeroed mesh bounds', () => {
        expect(withMesh({ profile_name: '', mesh_min: [0, 0], mesh_max: [0, 0] }).is_active).toBe(false)
    })

    it('is true when a profile is loaded', () => {
        expect(withMesh({ profile_name: 'default' }).is_active).toBe(true)
    })

    it('is true without a profile name when the mesh bounds are set', () => {
        expect(withMesh({ profile_name: '', mesh_min: [10, 10], mesh_max: [100, 100] }).is_active).toBe(true)
    })
})
