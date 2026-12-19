import httpCliente from 'api/services/httpCliente';

export const getMenuAPI = () => httpCliente.get('/app/get_menu');
export const getHealthAPI = () => httpCliente.get('/app/health');
