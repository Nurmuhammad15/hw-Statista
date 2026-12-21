import { useAsync } from './useAsync';
import { api } from '../lib/api';

export const useGroups = () => useAsync(() => api.get('groups', 'list'), []);
