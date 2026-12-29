// The only place that can raise a notification. It refuses anything but the made-up
// night: no advice for a real day until the model has earned it.

export const mayAlarm = (kind: string) => kind === "example";

export interface Notifier {
  ask: () => Promise<string>;
  show: (title: string, options: { body: string; tag: string }) => Promise<void> | void;
}

/** A notification shown by this phone itself; nothing is sent anywhere. */
export async function sendAlarm(kind: string, title: string, body: string, phone: Notifier): Promise<"sent" | "denied" | "refused"> {
  if (!mayAlarm(kind)) return "refused";
  try {
    if ((await phone.ask()) !== "granted") return "denied";
    await phone.show(title, { body, tag: "bruma-example" });
    return "sent";
  } catch {
    return "denied";
  }
}

export const thisPhone: Notifier = {
  ask: () => Notification.requestPermission(),
  show: async (title, options) => {
    const registration = await navigator.serviceWorker?.getRegistration();
    if (registration) await registration.showNotification(title, options);
    else new Notification(title, options);
  },
};
