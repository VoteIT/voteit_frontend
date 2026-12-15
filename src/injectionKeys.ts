import { InjectionKey, MaybeRef } from 'vue'

export const ReadonlyViewKey = Symbol('readonly') as InjectionKey<
  MaybeRef<boolean>
>

/** Whether user and author names open an info popup when clicked. Default true. */
export const UserPopupKey = Symbol('userPopup') as InjectionKey<boolean>
