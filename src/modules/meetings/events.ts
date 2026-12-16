import TypedEvent from '@/utils/TypedEvent'

/** The dialect of a meeting changed. Carries the meeting pk. */
export const meetingDialectChangedEvent = new TypedEvent<number>()
