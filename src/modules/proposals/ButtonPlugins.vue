<script setup lang="ts">
import { computed } from 'vue'

import useMeeting from '../meetings/useMeeting'
import useMeetingId from '../meetings/useMeetingId'

import { proposalButtonPlugins } from './registry'
import type { Proposal, ProposalButtonMode } from './types'

const props = defineProps<{
  mode?: ProposalButtonMode
  proposal: Proposal
}>()

const meetingId = useMeetingId()
const { meeting } = useMeeting(meetingId)

const plugins = computed(() =>
  meeting.value
    ? proposalButtonPlugins.getActivePlugins(meeting.value, props.mode)
    : []
)
</script>

<template>
  <component
    v-for="plugin in plugins"
    :key="plugin.id"
    :is="plugin.component"
    :mode="mode"
    :proposal="proposal"
  />
</template>
