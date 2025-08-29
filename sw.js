const CACHE_NAME = 'aamu-soccer-v1.0.0';
const DYNAMIC_CACHE = 'aamu-dynamic-v1.0.0';

// Files to cache immediately
const urlsToCache = [
    '/',
    '/index.html',
    '/manifest.json',
    '/images/icon-192x192.png',
    '/images/icon-512x512.png'
];

// Files that should always be fetched from network first
const networkFirst = [
    '/api/matches/current',
    '/api/players',
    '/api/admin'
];

// Files that can be cached first
const cacheFirst = [
    '/images/',
    '/manifest.json'
];

// Install event - cache core files
self.addEventListener('install', event => {
    console.log('Service Worker: Installing...');
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => {
                console.log('Service Worker: Caching core files');
                return cache.addAll(urlsToCache);
            })
            .then(() => {
                console.log('Service Worker: Core files cached successfully');
                return self.skipWaiting();
            })
            .catch(error => {
                console.error('Service Worker: Cache failed:', error);
            })
    );
});

// Activate event - clean up old caches
self.addEventListener('activate', event => {
    console.log('Service Worker: Activating...');
    event.waitUntil(
        caches.keys()
            .then(cacheNames => {
                return Promise.all(
                    cacheNames.map(cacheName => {
                        if (cacheName !== CACHE_NAME && cacheName !== DYNAMIC_CACHE) {
                            console.log('Service Worker: Deleting old cache:', cacheName);
                            return caches.delete(cacheName);
                        }
                    })
                );
            })
            .then(() => {
                console.log('Service Worker: Activated successfully');
                return self.clients.claim();
            })
    );
});

// Fetch event - handle network requests
self.addEventListener('fetch', event => {
    const { request } = event;
    const url = new URL(request.url);
    
    // Skip cross-origin requests
    if (url.origin !== location.origin) {
        return;
    }
    
    // Network first for API calls and real-time data
    if (networkFirst.some(path => url.pathname.includes(path))) {
        event.respondWith(networkFirstStrategy(request));
    }
    // Cache first for static assets
    else if (cacheFirst.some(path => url.pathname.includes(path))) {
        event.respondWith(cacheFirstStrategy(request));
    }
    // Stale while revalidate for HTML pages
    else if (request.destination === 'document') {
        event.respondWith(staleWhileRevalidateStrategy(request));
    }
    // Default strategy for everything else
    else {
        event.respondWith(networkFirstStrategy(request));
    }
});

// Network first strategy - for API calls and dynamic content
async function networkFirstStrategy(request) {
    try {
        // Try network first
        const networkResponse = await fetch(request);
        
        // If successful, cache the response
        if (networkResponse.ok && request.method === "GET") {
            const cache = await caches.open(DYNAMIC_CACHE);
            cache.put(request, networkResponse.clone());
        }
        
        return networkResponse;
    } catch (error) {
        // Network failed, try cache
        console.log('Network failed, trying cache for:', request.url);
        const cachedResponse = await caches.match(request);
        
        if (cachedResponse) {
            return cachedResponse;
        }
        
        // If no cache, return offline page for HTML requests
        if (request.destination === 'document') {
            return new Response(`
                <!DOCTYPE html>
                <html>
                <head>
                    <title>AAMU Soccer - Offline</title>
                    <meta name="viewport" content="width=device-width, initial-scale=1.0">
                    <style>
                        body {
                            font-family: Arial, sans-serif;
                            background: linear-gradient(135deg, #800020 0%, #1a1a1a 100%);
                            color: white;
                            text-align: center;
                            padding: 50px 20px;
                            min-height: 100vh;
                            margin: 0;
                            display: flex;
                            flex-direction: column;
                            justify-content: center;
                            align-items: center;
                        }
                        .offline-icon {
                            font-size: 4em;
                            margin-bottom: 20px;
                        }
                        h1 {
                            color: #fff;
                            margin-bottom: 20px;
                        }
                        p {
                            font-size: 1.2em;
                            margin-bottom: 30px;
                            opacity: 0.9;
                        }
                        .retry-btn {
                            background: white;
                            color: #800020;
                            border: none;
                            padding: 15px 30px;
                            border-radius: 25px;
                            font-size: 1.1em;
                            font-weight: bold;
                            cursor: pointer;
                            transition: transform 0.3s ease;
                        }
                        .retry-btn:hover {
                            transform: translateY(-2px);
                        }
                    </style>
                </head>
                <body>
                    <div class="offline-icon">🐕</div>
                    <h1>AAMU Soccer - Offline</h1>
                    <p>You're currently offline, but the Bulldogs spirit lives on!</p>
                    <p>Check your connection and try again.</p>
                    <button class="retry-btn" onclick="window.location.reload()">
                        Try Again
                    </button>
                </body>
                </html>
            `, {
                status: 200,
                headers: { 'Content-Type': 'text/html' }
            });
        }
        
        // For API requests, return a basic error response
        return new Response(JSON.stringify({
            error: 'You are currently offline',
            message: 'Please check your internet connection and try again'
        }), {
            status: 503,
            headers: { 'Content-Type': 'application/json' }
        });
    }
}

// Cache first strategy - for static assets
async function cacheFirstStrategy(request) {
    try {
        const cachedResponse = await caches.match(request);
        
        if (cachedResponse) {
            return cachedResponse;
        }
        
        // Not in cache, fetch from network
        const networkResponse = await fetch(request);
        
        if (networkResponse.ok) {
            const cache = await caches.open(CACHE_NAME);
            cache.put(request, networkResponse.clone());
        }
        
        return networkResponse;
    } catch (error) {
        console.error('Cache first strategy failed:', error);
        return new Response('Resource not available offline', { status: 404 });
    }
}

// Stale while revalidate strategy - for HTML pages
async function staleWhileRevalidateStrategy(request) {
    const cache = await caches.open(DYNAMIC_CACHE);
    const cachedResponse = await cache.match(request);
    
    const fetchPromise = fetch(request).then(networkResponse => {
        if (networkResponse.ok) {
            cache.put(request, networkResponse.clone());
        }
        return networkResponse;
    }).catch(() => cachedResponse);
    
    return cachedResponse || fetchPromise;
}

// Background sync for offline actions
self.addEventListener('sync', event => {
    console.log('Service Worker: Background sync triggered');
    
    if (event.tag === 'background-sync-updates') {
        event.waitUntil(syncUpdates());
    }
});

// Sync pending updates when back online
async function syncUpdates() {
    try {
        // Get pending updates from IndexedDB or localStorage
        const pendingUpdates = await getPendingUpdates();
        
        for (const update of pendingUpdates) {
            try {
                await fetch('/api/admin/live-update', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${update.token}`
                    },
                    body: JSON.stringify(update.data)
                });
                
                // Remove from pending updates
                await removePendingUpdate(update.id);
            } catch (error) {
                console.error('Failed to sync update:', error);
            }
        }
    } catch (error) {
        console.error('Background sync failed:', error);
    }
}

// Helper functions for pending updates
async function getPendingUpdates() {
    // In a real implementation, this would use IndexedDB
    return [];
}

async function removePendingUpdate(id) {
    // Remove the synced update from storage
    console.log('Removed pending update:', id);
}

// Push notifications for live updates
self.addEventListener('push', event => {
    console.log('Service Worker: Push notification received');
    
    const options = {
        body: 'New update available for AAMU Soccer!',
        icon: '/images/icon-192x192.png',
        badge: '/images/icon-72x72.png',
        vibrate: [100, 50, 100],
        data: {
            dateOfArrival: Date.now(),
            primaryKey: '1'
        },
        actions: [
            {
                action: 'explore',
                title: 'View Update',
                icon: '/images/icon-192x192.png'
            },
            {
                action: 'close',
                title: 'Close',
                icon: '/images/icon-192x192.png'
            }
        ]
    };
    
    if (event.data) {
        try {
            const payload = event.data.json();
            options.body = payload.message || options.body;
            options.title = payload.title || 'AAMU Soccer Update';
        } catch (error) {
            console.error('Error parsing push data:', error);
        }
    }
    
    event.waitUntil(
        self.registration.showNotification('AAMU Soccer', options)
    );
});

// Handle notification clicks
self.addEventListener('notificationclick', event => {
    console.log('Service Worker: Notification clicked');
    
    event.notification.close();
    
    if (event.action === 'explore') {
        event.waitUntil(
            clients.openWindow('/')
        );
    } else if (event.action === 'close') {
        // Just close the notification
        return;
    } else {
        // Default action - open the app
        event.waitUntil(
            clients.openWindow('/')
        );
    }
});

// Handle notification close
self.addEventListener('notificationclose', event => {
    console.log('Service Worker: Notification closed');
});

// Message handler for communication with main thread
self.addEventListener('message', event => {
    console.log('Service Worker: Message received:', event.data);
    
    if (event.data && event.data.type === 'SKIP_WAITING') {
        self.skipWaiting();
    }
    
    if (event.data && event.data.type === 'GET_VERSION') {
        event.ports[0].postMessage({ version: CACHE_NAME });
    }
});

// Periodic background sync (if supported)
self.addEventListener('periodicsync', event => {
    console.log('Service Worker: Periodic sync triggered');
    
    if (event.tag === 'content-sync') {
        event.waitUntil(updateCachedContent());
    }
});

// Update cached content in background
async function updateCachedContent() {
    try {
        const cache = await caches.open(DYNAMIC_CACHE);
        
        // Refresh key endpoints
        const endpoints = [
            '/api/matches/current',
            '/api/players',
            '/api/announcements'
        ];
        
        for (const endpoint of endpoints) {
            try {
                const response = await fetch(endpoint);
                if (response.ok) {
                    await cache.put(endpoint, response);
                }
            } catch (error) {
                console.error(`Failed to update cache for ${endpoint}:`, error);
            }
        }
    } catch (error) {
        console.error('Failed to update cached content:', error);
    }
}

console.log('Service Worker: Script loaded successfully');