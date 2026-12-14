import { shallowReactive, watch } from 'vue'

/**
 * Keep a range of proposals to select within what the proposal count allows.
 * A max that doesn't limit anything is 0.
 */
export function limitRange<T extends number | null>(
  { min, max }: { min: T; max: T },
  highestMin: number,
  proposals: number
) {
  const minLimit = Math.max(1, highestMin)
  return {
    min: min && min > minLimit ? minLimit : min,
    max: max && max >= proposals ? 0 : max
  }
}

/**
 * Keep poll settings within what the proposal count allows. Form fields only
 * validate when their own value changes, so rules can't do this.
 *
 * The moderator's own choice is kept, so it's back if more proposals are
 * selected.
 *
 * @param settings Reactive settings, changed in place
 * @param limit Get the limited fields from the moderator's choice
 */
export default function useProposalLimits<Settings extends object>(
  settings: Settings,
  proposals: () => number,
  limit: (choice: Settings, proposals: number) => Partial<Settings>
) {
  const choice = shallowReactive({ ...settings }) as Settings

  function applyLimits() {
    Object.assign(settings, limit(choice, proposals()))
  }

  /** Not limited, so that rules can tell what's wrong with the choice */
  function choose(values: Partial<Settings>) {
    Object.assign(choice, values)
    Object.assign(settings, values)
  }

  watch(proposals, applyLimits, { immediate: true })

  return { applyLimits, choice, choose }
}
