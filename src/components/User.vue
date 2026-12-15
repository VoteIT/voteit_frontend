<script setup lang="ts">
import { computed, inject } from 'vue'

import { UserPopupKey } from '@/injectionKeys'
import { getFullName } from '@/utils'
import useMeetingId from '@/modules/meetings/useMeetingId'
import useUserDetails from '@/modules/organisations/useUserDetails'

import UserPopup from './UserPopup.vue'

const props = defineProps<{
  noPopup?: boolean
  pk: number
  userid?: boolean
}>()

const popup = inject(UserPopupKey, true)

const { getUser } = useUserDetails(useMeetingId())
const user = computed(() => getUser(props.pk))
</script>

<template>
  <span v-if="(noPopup || !popup) && user" v-bind="props">
    {{ getFullName(user) }}
    <small v-if="userid && user.userid" class="text-secondary">
      ({{ user.userid }})
    </small>
  </span>
  <UserPopup v-else-if="user" :user="user">
    <template #activator="{ props }">
      <span v-bind="props" class="cursor-pointer">
        {{ getFullName(user) }}
        <small v-if="userid && user.userid" class="text-secondary">
          ({{ user.userid }})
        </small>
      </span>
    </template>
  </UserPopup>
</template>
