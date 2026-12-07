<template>
    <li class="commit px-3 py-2">
        <v-row class="flex-column flex-sm-row">
            <v-col>
                <h4 class="text-subtitle-2 mb-0">
                    {{ title }}
                    <v-chip
                        variant="outlined"
                        label
                        size="x-small"
                        class="ml-2 px-2"
                        @click="showDetails = !showDetails">
                        <v-icon size="small">{{ mdiDotsHorizontal }}</v-icon>
                    </v-chip>
                </h4>
                <p
                    v-if="showDetails"
                    class="text-caption text-medium-emphasis mb-2"
                    style="white-space: pre-line"
                    v-html="messageHtml"></p>
                <p class="text-caption mb-0">
                    <span class="font-weight-bold text-decoration-none text-white">
                        {{ author }}
                    </span>
                    <span>{{ commitFormatDate }}</span>
                </p>
            </v-col>
            <v-col class="v-col-auto pt-0 pt-sm-4">
                <v-chip
                    variant="outlined"
                    label
                    size="small"
                    :href="commitHref"
                    target="_blank"
                    rel="noopener noreferrer">
                    {{ commitShortSha }}
                </v-chip>
            </v-col>
        </v-row>
    </li>
</template>

<script lang="ts">
import { Component, Prop, mixins, toNative } from 'vue-facing-decorator'
import BaseMixin from '@/components/mixins/base'
import { mdiDotsHorizontal } from '@mdi/js'
import {
    ServerUpdateManagerStateGitRepo,
    ServerUpdateManagerStateGitRepoCommit,
} from '@/store/server/updateManager/types'
import Panel from '@/components/ui/Panel.vue'
import { textToHtml } from '@/plugins/sanitizeHtml'

@Component({
    components: { Panel },
})
class GitCommitsListDayCommit extends mixins(BaseMixin) {
    mdiDotsHorizontal = mdiDotsHorizontal

    @Prop({ required: true }) readonly commit!: ServerUpdateManagerStateGitRepoCommit
    @Prop({ required: true }) readonly repo!: ServerUpdateManagerStateGitRepo

    showDetails = false

    get title() {
        return this.commit.subject
    }

    // a commit message is plain text from the repository: escape it and link bare URLs (the <p> keeps line breaks)
    get messageHtml() {
        return textToHtml(this.commit.message, { breaks: false })
    }

    get author() {
        return this.commit.author
    }

    get commitFormatDate() {
        const commitDay = new Date(this.commit.date * 1000)
        commitDay.setHours(0, 0, 0, 0)
        const todayDay = new Date()
        todayDay.setHours(0, 0, 0, 0)
        const diff = Math.floor((todayDay.getTime() - commitDay.getTime()) / (1000 * 60 * 60 * 24))

        if (diff === 0) {
            const diffHours = Math.floor((new Date().getTime() - this.commit.date * 1000) / (1000 * 60 * 60))

            return this.$t('Machine.UpdatePanel.CommittedHoursAgo', { hours: diffHours })
        } else if (diff === 1) return this.$t('Machine.UpdatePanel.CommittedYesterday')
        else if (diff < 29) return this.$t('Machine.UpdatePanel.CommittedDaysAgo', { days: diff })
        else
            return this.$t('Machine.UpdatePanel.CommittedOnDate', {
                date: commitDay.toLocaleDateString(this.browserLocale, {
                    year: 'numeric',
                    month: 'short',
                    day: 'numeric',
                }),
            })
    }

    get repo_name() {
        return this.repo.repo_name ?? this.repo.name ?? ''
    }

    get commitHref() {
        return `https://github.com/${this.repo.owner}/${this.repo_name}/commit/${this.commit.sha}`
    }

    get commitShortSha() {
        return this.commit.sha.substring(0, 6)
    }
}
export default toNative(GitCommitsListDayCommit)
</script>

<style scoped>
li.commit {
    border-color: rgb(48, 54, 61);
    border-style: solid;
    border-width: 1px;
    border-bottom-width: 0;

    &:first-child {
        border-top-left-radius: 6px;
        border-top-right-radius: 6px;
    }

    &:last-child {
        border-bottom-width: 1px;
        border-bottom-left-radius: 6px;
        border-bottom-right-radius: 6px;
    }
}
</style>
