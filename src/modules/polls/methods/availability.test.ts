import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, expect, test, vi } from 'vitest'

vi.mock('@/utils/restApi', async (original) => ({
  ...(await original<object>()),
  default: { get: vi.fn() }
}))

import useOrgStore from '@/modules/organisations/useOrgStore'
import restApi from '@/utils/restApi'

import { pollPlugins } from '../registry'
import '.'

beforeEach(() => {
  setActivePinia(createPinia())
})

/** Methods for three proposals, in an organisation with these components */
async function getMethods(...components: object[]) {
  vi.mocked(restApi.get).mockResolvedValue({ pk: 1, components })
  await useOrgStore().fetchOrganisation()
  return pollPlugins.getAvailableMethods(3).map(({ id }) => id)
}

test('repeated IRV is only available with its organisation component', async () => {
  expect(await getMethods()).not.toContain('repeated_irv')
  expect(
    await getMethods({
      pk: 1,
      component_name: 'repeated_irv',
      enabled: true,
      is_valid: true,
      organisation: 1,
      settings: null
    })
  ).toContain('repeated_irv')
})
