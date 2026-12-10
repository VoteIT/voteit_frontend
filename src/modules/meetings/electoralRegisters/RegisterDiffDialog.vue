<script lang="ts" setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { DATETIME_SHORT, formatDate } from '@/utils/dates'
import DefaultDialog from '@/components/DefaultDialog.vue'
import UserList from '@/components/UserList.vue'

import type { ElectoralRegister } from './types'
import { diffRegisters, hasWeightedVotes } from './utils'

const props = defineProps<{
  registers?: [ElectoralRegister, ElectoralRegister]
}>()
const open = defineModel<boolean>({ default: false })

const { t } = useI18n()

/** Oldest first, so the diff always reads forward in time */
const ordered = computed(() => {
  if (!props.registers) return
  const [a, b] = props.registers
  return a.created <= b.created ? ([a, b] as const) : ([b, a] as const)
})

const weighted = computed(
  () => !!props.registers?.some((er) => hasWeightedVotes(er))
)

const sections = computed(() => {
  if (!ordered.value) return []
  const { added, removed, changed } = diffRegisters(...ordered.value)
  return [
    {
      key: 'added',
      icon: 'mdi-account-plus',
      title: t('electoralRegister.added'),
      users: added.map((w) => w.user),
      weights: new Map(added.map((w) => [w.user, `${w.weight}`]))
    },
    {
      key: 'removed',
      icon: 'mdi-account-minus',
      title: t('electoralRegister.removed'),
      users: removed.map((w) => w.user),
      weights: new Map(removed.map((w) => [w.user, `${w.weight}`]))
    },
    {
      key: 'changed',
      icon: 'mdi-scale-unbalanced',
      title: t('electoralRegister.changedWeight'),
      users: changed.map((w) => w.user),
      weights: new Map(changed.map((w) => [w.user, `${w.from} → ${w.to}`]))
    }
  ].filter((section) => section.users.length)
})
</script>

<template>
  <DefaultDialog v-model="open" :title="$t('electoralRegister.compare')">
    <template v-if="ordered">
      <p class="text-secondary mb-4">
        {{ formatDate(ordered[0].created, DATETIME_SHORT) }}
        →
        {{ formatDate(ordered[1].created, DATETIME_SHORT) }}
      </p>
      <v-alert
        v-if="!sections.length"
        type="info"
        :text="$t('electoralRegister.identical')"
      />
      <section v-for="section in sections" :key="section.key" class="mb-4">
        <h3>
          <v-icon :icon="section.icon" size="small" />
          {{ section.title }} ({{ section.users.length }})
        </h3>
        <UserList :userIds="section.users">
          <template
            v-if="weighted || section.key === 'changed'"
            #appendItem="{ user }"
          >
            <v-chip>
              {{ $t('electoralRegister.weight') }}:
              {{ section.weights.get(user) }}
            </v-chip>
          </template>
        </UserList>
      </section>
    </template>
  </DefaultDialog>
</template>
