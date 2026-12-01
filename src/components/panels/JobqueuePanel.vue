<template>
    <panel :icon="mdiTrayFull" :title="$t('JobQueue.JobQueue')" card-class="jobqueue-panel">
        <template #buttons>
            <v-btn
                v-if="queueState === 'paused'"
                color="success"
                :loading="loadings.includes('startJobqueue')"
                icon
                variant="text"
                rounded="0"
                :disabled="!klipperReadyForGui"
                @click="startJobqueue">
                <v-tooltip location="top">
                    <template #activator="{ props }">
                        <v-icon v-bind="props">{{ mdiPlay }}</v-icon>
                    </template>
                    <span>{{ $t('JobQueue.Start') }}</span>
                </v-tooltip>
            </v-btn>
            <v-btn
                v-if="['ready', 'loading'].includes(queueState)"
                color="warning"
                :loading="loadings.includes('pauseJobqueue')"
                icon
                variant="text"
                rounded="0"
                @click="pauseJobqueue">
                <v-tooltip location="top">
                    <template #activator="{ props }">
                        <v-icon v-bind="props">{{ mdiPause }}</v-icon>
                    </template>
                    <span>{{ $t('JobQueue.Pause') }}</span>
                </v-tooltip>
            </v-btn>
        </template>
        <v-row v-if="jobs.length" class="mx-0 mt-0">
            <v-col>
                <draggable
                    item-key="job_id"
                    :model-value="jobs"
                    handle=".handle"
                    class="jobqueue-list mb-3"
                    ghost-class="ghost"
                    group="jobs"
                    :force-fallback="true"
                    @end="updateOrder">
                    <template #item="{ element: job }">
                        <jobqueue-entry :job="job" :show-handle="true" />
                    </template>
                </draggable>
                <jobqueue-entry-sum :jobs="jobs" />
            </v-col>
        </v-row>
        <v-card-text v-else>
            <p>{{ $t('JobQueue.Empty') }}</p>
        </v-card-text>
    </panel>
</template>

<script lang="ts">
import { Component, mixins, toNative } from 'vue-facing-decorator'
import BaseMixin from '@/components/mixins/base'
import Panel from '@/components/ui/Panel.vue'
import { mdiPlay, mdiPause, mdiTrayFull } from '@mdi/js'
import JobqueueEntry from '@/components/panels/Status/JobqueueEntry.vue'
import draggable from 'vuedraggable'
import JobqueueEntrySum from '@/components/panels/Status/JobqueueEntrySum.vue'
import { DraggableEndEvent } from '@/types/vuedraggable'
@Component({
    components: { JobqueueEntrySum, draggable, JobqueueEntry, Panel },
})
class JobqueuePanel extends mixins(BaseMixin) {
    mdiPlay = mdiPlay
    mdiPause = mdiPause
    mdiTrayFull = mdiTrayFull

    get jobs() {
        return this.$store.getters['server/jobQueue/getJobs']
    }

    get queueState() {
        return this.$store.state.server.jobQueue.queue_state ?? ''
    }

    startJobqueue() {
        this.$store.dispatch('server/jobQueue/start')
    }

    pauseJobqueue() {
        this.$store.dispatch('server/jobQueue/pause')
    }

    updateOrder(event: DraggableEndEvent) {
        this.$store.dispatch('server/jobQueue/changePosition', {
            newIndex: event.newIndex,
            oldIndex: event.oldIndex,
        })
    }
}
export default toNative(JobqueuePanel)
</script>

<style lang="scss">
.jobqueue-list > .jobqueue-list-entry + .jobqueue-list-entry {
    border-top: 1px solid rgba(255, 255, 255, 0.12);
}

.jobqueue-list > div.ghost {
    background-color: rgba(255, 255, 255, 0.12);
}

.theme--light .jobqueue-list > .jobqueue-list-entry + .jobqueue-list-entry {
    border-top: 1px solid rgba(0, 0, 0, 0.12);
}
</style>
