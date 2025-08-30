// WebSocketProvider.tsx
import React, {
    createContext,
    useEffect,
    useState,
    useRef,
    ReactNode,
} from 'react';

interface WebSocketContextType {
    socket: WebSocket | null;
    notifications: string[];
    chatNotifications: string[];
    clearNotifications: () => void;
}

export const WebSocketContext = createContext<WebSocketContextType>({
    socket: null,
    notifications: [],
    chatNotifications: [],
    clearNotifications: () => {},
});

const WebSocketProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
    const [socket, setSocket] = useState<WebSocket | null>(null);
    const [notifications, setNotifications] = useState<string[]>([]);
    const [chatNotifications, setChatNotifications] = useState<string[]>([]);
    const wsRef = useRef<WebSocket | null>(null);

    const clearNotifications = () => setNotifications([]);

    useEffect(() => {
        const ws = new WebSocket(
            `wss://insightpulse-ws.diligentoneplatform-dev.com`
        );

        wsRef.current = ws;
        setSocket(ws);

        ws.onopen = () => {
            console.log('WebSocket connected');
        };

        ws.onmessage = (event) => {
            console.log('WebSocket message received:', event.data);
            try {
                const data = JSON.parse(event.data);

                if (data.type === 'notification') {
                    const notificationEntry = {
                        type: data.type,
                        data: {
                            prompt: data.data?.prompt || [],
                            response: data.data?.response || [],
                            timestamp:
                                data.data?.timestamp ||
                                new Date().toISOString(),
                        },
                    };

                    // Validate notificationEntry before adding
                    if (
                        notificationEntry &&
                        notificationEntry.data.prompt.length > 0
                    ) {
                        const existing = JSON.parse(
                            localStorage.getItem('notifications') || '[]'
                        );
                        const updated = [...existing, notificationEntry];
                        localStorage.setItem(
                            'notifications',
                            JSON.stringify(updated)
                        );

                        // Update in-memory state
                        setNotifications((prev) => [
                            ...prev,
                            JSON.stringify(notificationEntry),
                        ]);
                    } else {
                        console.warn(
                            'Invalid notification entry:',
                            notificationEntry
                        );
                    }
                } else if (data.type === 'onMessage') {
                    const message = data?.data?.response?.[0]?.text || '';
                    setChatNotifications([message]); // Overwriting for now
                }

                if (data.type === 'sessionUpdate') {
                    console.log('Session update received:', data);
                }
            } catch (e) {
                console.error('Failed to parse WebSocket message:', e);
            }
        };

        ws.onclose = (event) => {
            console.log('WebSocket closed:', event);
            setSocket(null);
        };

        ws.onerror = (error) => {
            console.error('WebSocket error:', error);
        };
    }, []);

    return (
        <WebSocketContext.Provider
            value={{
                socket,
                notifications,
                chatNotifications,
                clearNotifications,
            }}
        >
            {children}
        </WebSocketContext.Provider>
    );
};

export default WebSocketProvider;
