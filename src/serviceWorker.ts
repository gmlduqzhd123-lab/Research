export const updateEvent = 'research-studio-update';
let updateAvailable = false;
/** True once a new version took control of this page; the open page still runs the old code. */
export const isUpdateAvailable = () => updateAvailable;

export function registerServiceWorker() {
  if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return;
  window.addEventListener('load', () => {
    // A new worker takes control right after a deploy; the open page still runs the old code.
    let hadController = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadController) {
        updateAvailable = true;
        window.dispatchEvent(new Event(updateEvent));
      }
      hadController = true;
    });
    navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`)
      .then(registration => {
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') registration.update().catch(() => {});
        });
      })
      .catch(() => {});
  });
}
