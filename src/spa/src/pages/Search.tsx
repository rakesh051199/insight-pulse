import React, { useEffect, useState, useRef } from 'react';
import {
    Box,
    TextField,
    Typography,
    InputAdornment,
    IconButton,
    CircularProgress,
} from '@mui/material';
import ArrowCircleRightIcon from '@mui/icons-material/ArrowCircleRight';
import axios from 'axios';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { WebSocketContext } from '../Websocket';

interface HistoryEntry {
    query: string;
    response: string;
}

const SearchComponent = () => {
    const [searchQuery, setSearchQuery] = useState('');
    const [conversation, setConversation] = useState<HistoryEntry[]>([]);
    const [loading, setLoading] = useState(false);
    const [previousResponse, setPreviousResponse] = useState<any>(null);
    const { socket, chatNotifications } = React.useContext(WebSocketContext);
    const messagesEndRef = useRef<HTMLDivElement>(null);

    // Scroll to bottom on new messages
    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [conversation, loading]);

    const getStoredData = (): HistoryEntry[] => {
        const stored = localStorage.getItem('searchHistory');
        return stored ? JSON.parse(stored) : [];
    };

    const saveToLocalStorage = (data: HistoryEntry[]) => {
        localStorage.setItem('searchHistory', JSON.stringify(data));
    };

    const handleSubmitQuery = async (
        event: React.MouseEvent<HTMLButtonElement>
    ) => {
        event.preventDefault();
        const query = searchQuery.trim();
        if (query.length < 2) return;

        setLoading(false);
        setSearchQuery('');

        const storedData = getStoredData();
        const isFirstTime = storedData.length === 0;

        if (isFirstTime) {
            try {
                setConversation((prev) => [
                    ...prev,
                    { query, response: 'typing...' },
                ]);

                const response = await axios.post(
                    `https://insightpulse-api.diligentoneplatform-dev.com/search?query=${query}&type=fuzzy`,
                    {
                        emailId: localStorage.getItem('emailId'),
                    }
                );

                const parsed = response.data.data;
                const markdown =
                    parsed.length > 0
                        ? JSON.parse(parsed[0].response)[0].text
                        : 'No results found';

                // Simulate a delay for UX consistency
                setTimeout(() => {
                    const updated = [
                        ...getStoredData(), // refetch in case localStorage updated in between
                        { query, response: markdown },
                    ];
                    setConversation(updated);
                    saveToLocalStorage(updated);
                    setPreviousResponse(parsed);
                    setLoading(false);
                }, 500);
            } catch (error) {
                console.error('Error during first-time search:', error);
                setLoading(false);
            }
        } else {
            try {
                socket?.send(
                    JSON.stringify({
                        action: 'onMessage',
                        query,
                        context: JSON.stringify(previousResponse),
                    })
                );
                setConversation((prev) => [
                    ...prev,
                    { query, response: 'typing...' },
                ]);
                setLoading(false);
            } catch (err) {
                console.error('Error sending WebSocket message:', err);
                setLoading(false);
            }
        }
    };

    useEffect(() => {
        console.log('WebSocket response:', chatNotifications);
        console.log('Loading state:', loading);
        if (!loading && chatNotifications.length > 0) {
            const latestResponse = chatNotifications[0];
            const updated = [...conversation];
            updated[updated.length - 1] = {
                ...updated[updated.length - 1],
                response: latestResponse,
            };
            console.log('Updated conversation:', updated);
            setConversation(updated);
            setPreviousResponse(latestResponse);
            saveToLocalStorage(updated);
            setLoading(false);
        }
    }, [chatNotifications]);

    useEffect(() => {
        setConversation([]);
        localStorage.removeItem('searchHistory');
    }, []);

    const renderInputBox = () => (
        <TextField
            label="Type your query to start a search..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            fullWidth
            autoFocus
            variant="outlined"
            InputProps={{
                endAdornment: searchQuery.length >= 1 && (
                    <InputAdornment position="end">
                        <IconButton onClick={handleSubmitQuery}>
                            <ArrowCircleRightIcon />
                        </IconButton>
                    </InputAdornment>
                ),
            }}
        />
    );

    return (
        <Box
            sx={{
                minHeight: 'calc(100vh - 64px)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                px: 2,
                pt: 2,
                pb: 10,
                position: 'relative',
            }}
        >
            {conversation.length === 0 ? (
                <Box
                    sx={{
                        flex: 1,
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        width: '100%',
                    }}
                >
                    <Typography
                        variant="h6"
                        sx={{ mb: 4, textAlign: 'center' }}
                    >
                        Welcome to our knowledge base!
                    </Typography>
                    <Box sx={{ width: '100%', maxWidth: 700 }}>
                        {renderInputBox()}
                    </Box>
                </Box>
            ) : (
                <>
                    {/* Chat UI */}
                    <Box
                        sx={{
                            width: '100%',
                            maxWidth: 700,
                            flex: 1,
                            overflowY: 'auto',
                            mt: 2,
                        }}
                    >
                        {conversation.map((entry, index) => (
                            <Box key={index} sx={{ mb: 4 }}>
                                <Typography
                                    variant="subtitle2"
                                    color="primary"
                                    gutterBottom
                                >
                                    Me:
                                </Typography>
                                <Typography variant="body1" sx={{ mb: 1 }}>
                                    {entry.query}
                                </Typography>
                                <Typography
                                    variant="subtitle2"
                                    color="secondary"
                                    gutterBottom
                                >
                                    InsightPulseAgent:
                                </Typography>
                                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                                    {entry.response}
                                </ReactMarkdown>
                            </Box>
                        ))}

                        {loading && (
                            <Box
                                sx={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    mt: 2,
                                }}
                            >
                                <CircularProgress size={20} sx={{ mr: 1 }} />
                                <Typography variant="body2">
                                    Typing...
                                </Typography>
                            </Box>
                        )}

                        <div ref={messagesEndRef} />
                    </Box>

                    {/* Input box fixed at bottom */}
                    <Box
                        sx={{
                            position: 'fixed',
                            bottom: 0,
                            left: 0,
                            right: 0,
                            backgroundColor: '#fff',
                            px: 2,
                            py: 1,
                        }}
                    >
                        <Box maxWidth={700} mx="auto">
                            {renderInputBox()}
                        </Box>
                    </Box>
                </>
            )}
        </Box>
    );
};

export default SearchComponent;
