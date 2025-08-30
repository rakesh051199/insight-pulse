import React from 'react';
import {
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    Paper,
} from '@mui/material';
import { marked } from 'marked';

interface NotificationTableProps {
    popoverMode?: boolean;
    onClose?: () => void;
}

const NotificationTable: React.FC<NotificationTableProps> = ({
    popoverMode,
    onClose,
}) => {
    const notifications = JSON.parse(
        localStorage.getItem('notifications') || '[]'
    );

    const handleClick = (timestamp: string) => {
        if (popoverMode && onClose) onClose(); // close the popover
        const notification = notifications.find(
            (n: any) => n.data.timestamp === timestamp
        );

        if (!notification) return;
        const html = `
            <html>
                <head>
                <title>Notification</title>
                <style>
                    body {
                    font-family: 'Segoe UI', sans-serif;
                    padding: 20px;
                    color: #333;
                    background: #f9f9f9;
                    }
                    h2 {
                    margin-top: 30px;
                    border-bottom: 1px solid #ddd;
                    padding-bottom: 5px;
                    }
                    pre {
                    background: #eee;
                    padding: 10px;
                    border-radius: 5px;
                    overflow-x: auto;
                    }
                    hr {
                    border: 0;
                    border-top: 1px solid #ccc;
                    margin: 20px 0;
                    }
                    .response-block {
                    margin-bottom: 20px;
                    }
                </style>
                </head>
                <body>
                <h2>Overview</h2>
                ${notification.data.prompt
                    .map(
                        (p: any) =>
                            `<div class="response-block">${marked.parse(p.content)}</div>`
                    )
                    .join('')}
                <h2>Response</h2>
                ${notification.data.response
                    .map(
                        (r: any) =>
                            `<div class="response-block">${marked.parse(r.text)}</div>`
                    )
                    .join('<hr/>')}
                </body>
            </html>
        `;
        const win = window.open('', '_blank');
        if (win) {
            win.document.write(
                `<html><head><title>Notification</title></head><body>${html}</body></html>`
            );
            win.document.close();
        }
    };

    return (
        <TableContainer
            component={Paper}
            variant={popoverMode ? 'outlined' : undefined}
        >
            <Table size={popoverMode ? 'small' : 'medium'}>
                <TableHead>
                    <TableRow>
                        <TableCell>
                            <strong>Timestamp</strong>
                        </TableCell>
                        <TableCell>
                            <strong>Summary</strong>
                        </TableCell>
                    </TableRow>
                </TableHead>
                <TableBody>
                    {notifications.map((row: any, index: number) => (
                        <TableRow
                            key={index}
                            hover
                            onClick={() => handleClick(row.data.timestamp)}
                            sx={{ cursor: 'pointer' }}
                        >
                            <TableCell>
                                {new Date(row.data.timestamp).toLocaleString()}
                            </TableCell>
                            <TableCell>
                                {row.data.prompt?.[0]?.content?.slice(0, 50)}...
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </TableContainer>
    );
};

export default NotificationTable;
