import { ConfigFileSection } from '@/store/files/types'

const LINE_REGEX = /^[^#\S]*?(\[(?<section>.*?)]|(?<name>\w+)\s*?[:=])/i

export function parseConfigFileStructure(source: string): ConfigFileSection[] {
    const lines = source.split(/\n/)
    const structure: ConfigFileSection[] = []

    for (let i = 0; i < lines.length; i++) {
        const match = LINE_REGEX.exec(lines[i])
        if (!match?.groups) continue

        if (match.groups.section) {
            structure.push({ name: match.groups.section, type: 'section', line: i + 1, children: [] })
            continue
        }

        if (structure.length && match.groups.name) {
            structure[structure.length - 1].children.push({ name: match.groups.name, type: 'item', line: i + 1 })
        }
    }

    return structure
}

/** Changes only when the structure changes, so most edits do not rebuild the tree view. */
export function configFileStructureKey(structure: ConfigFileSection[]): string {
    return JSON.stringify(structure)
}
