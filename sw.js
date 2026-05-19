const CACHE_NAME = 'jarvis-v1';

self.addEventListener('install', e => {
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(clients.claim());
});

self.addEventListener('message', e => {
  if (e.data && e.data.type === 'SCHEDULE_CHECK') {
    checkReminders();
  }
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(clients.openWindow('/jarvis/'));
});

async function checkReminders() {
  const now = new Date();
  const data = await getStoredData();
  if (!data) return;

  const { appointments, memories } = data;
  const todayStr = now.toDateString();

  for (const apt of appointments) {
    const aptDate = new Date(apt.datetime);
    const diffMs = aptDate - now;
    const diffMin = diffMs / 60000;

    if (aptDate.toDateString() === todayStr && !apt.notifiedMorning) {
      if (now.getHours() >= 7 && now.getHours() < 8) {
        await sendNotification(
          `☀️ Guten Morgen! Heute: ${apt.title}`,
          `${formatTime(aptDate)} Uhr${apt.checklist ? '\n\nCheckliste:\n' + apt.checklist.map(i => '• ' + i).join('\n') : ''}`,
          apt.id + '_morning'
        );
        apt.notifiedMorning = true;
      }
    }

    if (diffMin > 55 && diffMin < 65 && !apt.notified1h) {
      await sendNotification(
        `⏰ In 1 Stunde: ${apt.title}`,
        apt.checklist ? 'Checkliste:\n' + apt.checklist.map(i => '• ' + i).join('\n') : 'Vergiss nichts!',
        apt.id + '_1h'
      );
      apt.notified1h = true;
    }

    if (diffMin > 13 && diffMin < 17 && !apt.notifiedDeparture) {
      await sendNotification(
        `🚗 Gleich losfahren: ${apt.title}`,
        apt.checklist ? 'Alles eingepackt?\n' + apt.checklist.map(i => '☐ ' + i).join('\n') : 'Es ist fast Zeit loszufahren!',
        apt.id + '_departure'
      );
      apt.notifiedDeparture = true;
    }
  }

  for (const mem of (memories || [])) {
    if (!mem.remindAt) continue;
    const remindDate = new Date(mem.remindAt);
    const diffMs = remindDate - now;
    const diffMin = diffMs / 60000;
    if (diffMin > -2 && diffMin < 2 && !mem.notified) {
      await sendNotification(
        `🧠 Jarvis erinnert dich`,
        mem.text,
        mem.id + '_memory'
      );
      mem.notified = true;
    }
  }

  await saveStoredData(data);
}

async function sendNotification(title, body, tag) {
  const permission = await self.registration.showNotification(title, {
    body,
    tag,
    icon: '/jarvis/icons/icon-192.png',
    badge: '/jarvis/icons/icon-192.png',
    vibrate: [200, 100, 200],
    requireInteraction: true
  });
}

function formatTime(date) {
  return date.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
}

async function getStoredData() {
  try {
    const cache = await caches.open(CACHE_NAME);
    const response = await cache.match('jarvis-data');
    if (!response) return { appointments: [], memories: [] };
    return await response.json();
  } catch { return { appointments: [], memories: [] }; }
}

async function saveStoredData(data) {
  try {
    const cache = await caches.open(CACHE_NAME);
    await cache.put('jarvis-data', new Response(JSON.stringify(data)));
  } catch {}
}
