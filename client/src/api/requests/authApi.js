import httpCliente from 'api/services/httpCliente';

export const loginAPI = (email, password) => httpCliente.post('/auth/login', { email, password });
export const logoutAPI = () => httpCliente.post('/auth/logout');
export const verifyTokenAPI = () => httpCliente.get('/auth/verify_token');
export const updateThemeModeAPI = (themeMode) => httpCliente.put('/auth/update_theme_mode', { themeMode });
export const updatePasswordAPI = (currentPassword, newPassword) =>
  httpCliente.put('/auth/update_password', { currentPassword, newPassword });
