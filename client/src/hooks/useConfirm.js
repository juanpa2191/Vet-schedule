import { useContext } from 'react';
import { ConfirmContext } from 'contexts/ConfirmContext';

export default function useConfirm() {
  return useContext(ConfirmContext).confirm;
}
