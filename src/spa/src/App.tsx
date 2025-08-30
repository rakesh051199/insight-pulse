import React, { useState, useContext, useEffect } from 'react';
import {
    BrowserRouter as Router,
    Routes,
    Route,
    useLocation,
    useNavigate,
} from 'react-router-dom';
import {
    AppBar,
    Toolbar,
    IconButton,
    Typography,
    Drawer,
    List,
    ListItemButton,
    ListItemIcon,
    ListItemText,
    CssBaseline,
    Box,
    Divider,
    Tooltip,
    Popover,
    List as MUIList,
    Badge,
} from '@mui/material';
import MenuIcon from '@mui/icons-material/Menu';
import HomeIcon from '@mui/icons-material/Home';
import AppsIcon from '@mui/icons-material/Apps';
import NotificationsIcon from '@mui/icons-material/Notifications';
import SearchComponent from './pages/Search';
import Login from './pages/Login';
import WebSocketProvider, { WebSocketContext } from './Websocket';
import NotificationTable from './pages/NotificationTable';

const drawerWidth = 240;
const collapsedWidth = 72;

const navItems = [
    { label: 'Home', icon: <HomeIcon />, path: '/home' },
    { label: 'Services', icon: <AppsIcon />, path: '/services' },
];

function Sidebar({ open }: { open: boolean }) {
    const location = useLocation();
    const navigate = useNavigate();

    return (
        <Drawer
            variant="permanent"
            sx={{
                width: open ? drawerWidth : collapsedWidth,
                flexShrink: 0,
                '& .MuiDrawer-paper': {
                    width: open ? drawerWidth : collapsedWidth,
                    transition: 'width 0.3s',
                    overflowX: 'hidden',
                    boxSizing: 'border-box',
                },
            }}
        >
            <Toolbar />
            <Divider />
            <List>
                {navItems.map((item) => {
                    const selected = location.pathname === item.path;
                    return (
                        <Tooltip
                            title={open ? '' : item.label}
                            placement="right"
                            arrow
                            key={item.label}
                        >
                            <ListItemButton
                                selected={selected}
                                onClick={() => navigate(item.path)}
                                sx={{
                                    justifyContent: open ? 'initial' : 'center',
                                    px: 2.5,
                                    '&.Mui-selected': {
                                        backgroundColor: 'transparent',
                                        color: '#282e37',
                                    },
                                    '&.Mui-selected:hover': {
                                        backgroundColor: 'transparent',
                                    },
                                    '& .MuiListItemIcon-root': {
                                        color: '#282e37',
                                        minWidth: 0,
                                        mr: open ? 2 : 'auto',
                                        justifyContent: 'center',
                                    },
                                }}
                            >
                                <ListItemIcon>{item.icon}</ListItemIcon>
                                {open && <ListItemText primary={item.label} />}
                            </ListItemButton>
                        </Tooltip>
                    );
                })}
            </List>
        </Drawer>
    );
}

function TopBar({
    toggleDrawer,
    notificationCount,
}: {
    toggleDrawer: () => void;
    notificationCount: number;
}) {
    const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
    const open = Boolean(anchorEl);
    const id = open ? 'notification-popover' : undefined;
    const handleNotificationClick = (event: React.MouseEvent<HTMLElement>) => {
        setAnchorEl(event.currentTarget);
    };

    const handleClose = () => {
        setAnchorEl(null);
    };

    return (
        <>
            <AppBar
                position="fixed"
                sx={{
                    zIndex: (theme) => theme.zIndex.drawer + 1,
                    backgroundColor: '#fff',
                    color: '#282e37',
                    boxShadow: 'none',
                    borderBottom: '1px solid #e0e0e0',
                }}
            >
                <Toolbar>
                    <IconButton edge="start" onClick={toggleDrawer}>
                        <MenuIcon />
                    </IconButton>
                    <Box
                        sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}
                    >
                        <img src="/AppLogo.png" alt="logo" height="40" />
                        <Typography variant="h6" noWrap>
                            InsightPulse
                        </Typography>
                    </Box>
                    <Box sx={{ flexGrow: 1 }} />
                    <IconButton onClick={handleNotificationClick}>
                        <Badge
                            badgeContent={notificationCount}
                            color="error"
                            invisible={notificationCount === 0}
                        >
                            <NotificationsIcon />
                        </Badge>
                    </IconButton>
                </Toolbar>
            </AppBar>

            <Popover
                id={id}
                open={open}
                anchorEl={anchorEl}
                onClose={handleClose}
                anchorOrigin={{
                    vertical: 'bottom',
                    horizontal: 'right',
                }}
                transformOrigin={{
                    vertical: 'top',
                    horizontal: 'right',
                }}
            >
                <Box sx={{ p: 2, minWidth: 300 }}>
                    <Typography variant="subtitle1" gutterBottom>
                        Notifications
                    </Typography>
                    <NotificationTable
                        popoverMode={true}
                        onClose={handleClose}
                    />
                </Box>
            </Popover>
        </>
    );
}

function ServicesPage() {
    return (
        <Typography variant="h4" sx={{ p: 3 }}>
            Services Content
        </Typography>
    );
}

function AppContent({
    drawerOpen,
    toggleDrawer,
}: {
    drawerOpen: boolean;
    toggleDrawer: () => void;
}) {
    const location = useLocation();
    const { notifications, clearNotifications } = useContext(WebSocketContext);
    const [notificationCount, setNotificationCount] = useState(0);

    useEffect(() => {
        const stored = JSON.parse(
            localStorage.getItem('notifications') || '[]'
        );
        setNotificationCount(stored.length);
    }, [notifications]);

    return location.pathname !== '/login' ? (
        <Box sx={{ display: 'flex' }}>
            <CssBaseline />
            <TopBar
                toggleDrawer={toggleDrawer}
                notificationCount={notificationCount}
            />
            <Sidebar open={drawerOpen} />
            <Box
                component="main"
                sx={{
                    flexGrow: 1,
                    p: 3,
                    mt: 8,
                    ml: drawerOpen ? `${drawerWidth}px` : `${collapsedWidth}px`,
                    transition: 'margin 0.3s',
                }}
            >
                <Routes>
                    <Route path="/home" element={<SearchComponent />} />
                    <Route path="/services" element={<ServicesPage />} />
                    <Route path="*" element={<SearchComponent />} />
                    {/* <Route
                        path="/notification/:timestamp"
                        element={<NotificationDetail />}
                    /> */}
                    <Route
                        path="/notifications"
                        element={<NotificationTable />}
                    />
                </Routes>
            </Box>
        </Box>
    ) : (
        <Box>
            <Routes>
                <Route path="/login" element={<Login />} />
            </Routes>
        </Box>
    );
}

export default function App() {
    const [drawerOpen, setDrawerOpen] = React.useState(false);
    const toggleDrawer = () => setDrawerOpen(false);

    return (
        <WebSocketProvider>
            <Router>
                <AppContent
                    drawerOpen={drawerOpen}
                    toggleDrawer={toggleDrawer}
                />
            </Router>
        </WebSocketProvider>
    );
}
