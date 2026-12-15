import { accessKey, accessPreference } from '../src/access';

/** Browser storage of a teacher who has already entered the password. */
export const unlockedState = (origin: string) => ({
  cookies: [],
  origins: [{ origin, localStorage: [{ name: accessPreference, value: accessKey }] }],
});
