<template>
    <div>
        <v-timeline-item size="small" class="git-commit-list-day">
            <v-row class="pt-0">
                <v-col class="pr-12">
                    <h3 class="text-caption">
                        {{ $t('Machine.UpdatePanel.CommitsOnDate', { date: groupedCommitsDate }) }}
                    </h3>
                    <ul class="commits mt-3 pl-0">
                        <git-commits-list-day-commit
                            v-for="commit of groupedCommits.commits"
                            :key="commit.sha"
                            :commit="commit"
                            :repo="repo" />
                    </ul>
                </v-col>
            </v-row>
        </v-timeline-item>
    </div>
</template>

<script lang="ts">
import { Component, Prop, mixins, toNative } from 'vue-facing-decorator'
import BaseMixin from '@/components/mixins/base'
import {
    ServerUpdateManagerStateGitRepo,
    ServerUpdateManagerStateGitRepoGroupedCommits,
} from '@/store/server/updateManager/types'
import Panel from '@/components/ui/Panel.vue'
import GitCommitsListDayCommit from '@/components/panels/Machine/UpdatePanel/GitCommitsListDayCommit.vue'

@Component({
    components: { Panel, GitCommitsListDayCommit },
})
class GitCommitsListDay extends mixins(BaseMixin) {
    @Prop({ required: true }) readonly groupedCommits!: ServerUpdateManagerStateGitRepoGroupedCommits
    @Prop({ required: true }) readonly repo!: ServerUpdateManagerStateGitRepo

    get groupedCommitsDate() {
        return new Date(this.groupedCommits.date).toLocaleDateString(this.browserLocale, {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
        })
    }
}
export default toNative(GitCommitsListDay)
</script>

<style scoped>
ul.commits {
    list-style: none;
}
</style>
