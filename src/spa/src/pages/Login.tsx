import { useState } from 'react';
import { Box, TextField, Button, Typography } from '@mui/material';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';

export default function Login() {
    const [email, setEmail] = useState('');
    const navigate = useNavigate();

    const handleLogin = async (e: any) => {
        e.preventDefault();
        try {
            const response = await axios.post(
                'https://insightpulse-api.diligentoneplatform-dev.com/login',
                {
                    emailId: email,
                }
            );
            if (JSON.parse(response.data.isAvailable)) {
                navigate('/home');
            } else {
                alert('Login failed: Invalid email');
                console.error('Login failed: Invalid email');
            }
        } catch (e) {
            alert(`Login failed:, ${e}`);
            console.error('Login failed:', e);
        }
    };

    return (
        <Box
            sx={{
                minHeight: '100vh',
                display: 'flex',
                justifyContent: 'center',
                alignItems: 'center',
                backgroundColor: 'lightgray',
                padding: '16px',
            }}
        >
            <form onSubmit={handleLogin}>
                <Box
                    sx={{
                        maxWidth: '400px',
                        width: '100%',
                        padding: '32px',
                        boxShadow: '0 4px 12px rgba(0, 0, 0, 0.1)',
                        borderRadius: '12px',
                        backgroundColor: '#fff',
                    }}
                >
                    <Typography
                        variant="h4"
                        color="#282e37"
                        textAlign="center"
                        gutterBottom
                    >
                        Login
                    </Typography>
                    <TextField
                        fullWidth
                        label="Email"
                        margin="normal"
                        value={email}
                        sx={{
                            '& .MuiOutlinedInput-root': {
                                borderRadius: '10px', // Makes the input field rounded
                            },
                        }}
                        onChange={(e) => setEmail(e.target.value)}
                        required
                        type="email"
                    />
                    <Button
                        variant="contained"
                        type="submit"
                        fullWidth
                        sx={{
                            mt: 2,
                            borderRadius: '50px',
                            backgroundColor: '#282e37',
                        }}
                    >
                        Login
                    </Button>
                </Box>
            </form>
        </Box>
    );
}
