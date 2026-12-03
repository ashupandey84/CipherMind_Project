import axios from 'axios';

const API = import.meta.env?.VITE_API_URL || 'http://localhost:5000/api';
export const http = axios.create({ baseURL: API, timeout: 30000, headers: { 'Content-Type': 'application/json' } });

export async function request(path, body, client = http) {
  try {
    const response = await client.post(path, body);
    return response.data;
  } catch (error) {
    if (error.response) throw new Error(error.response.data?.error || 'The request could not be completed.');
    if (error.code === 'ECONNABORTED') throw new Error('CipherMind API request timed out. Please try again.');
    throw new Error('CipherMind API is offline. Start the Flask backend and try again.');
  }
}
