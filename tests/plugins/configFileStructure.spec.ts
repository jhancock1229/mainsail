import { describe, expect, it } from 'vitest'
import { configFileStructureKey, parseConfigFileStructure } from '@/plugins/configFileStructure'

const cfg = [
    '# a comment',
    '[printer]',
    'kinematics: cartesian',
    'max_velocity = 300',
    '#max_accel: 3000',
    '',
    '[gcode_macro START]',
    'gcode:',
    '    G28',
    '    M117 x: y',
].join('\n')

describe('parseConfigFileStructure', () => {
    it('lists sections and their options with line numbers, without comments or macro bodies', () => {
        expect(parseConfigFileStructure(cfg)).toEqual([
            {
                name: 'printer',
                type: 'section',
                line: 2,
                children: [
                    { name: 'kinematics', type: 'item', line: 3 },
                    { name: 'max_velocity', type: 'item', line: 4 },
                ],
            },
            {
                name: 'gcode_macro START',
                type: 'section',
                line: 7,
                children: [{ name: 'gcode', type: 'item', line: 8 }],
            },
        ])
    })

    it('ignores options before the first section', () => {
        expect(parseConfigFileStructure('foo: 1\n[bar]')).toEqual([
            { name: 'bar', type: 'section', line: 2, children: [] },
        ])
    })
})

describe('configFileStructureKey', () => {
    // the editor keeps its tree when the key is unchanged, so typing a value must not change it
    it('stays the same when only values change and changes with the structure', () => {
        const key = configFileStructureKey(parseConfigFileStructure(cfg))

        expect(configFileStructureKey(parseConfigFileStructure(cfg.replace('300', '3000')))).toBe(key)
        expect(configFileStructureKey(parseConfigFileStructure(cfg.replace('max_velocity', 'max_vel')))).not.toBe(key)
        expect(configFileStructureKey(parseConfigFileStructure(`\n${cfg}`))).not.toBe(key)
    })
})
