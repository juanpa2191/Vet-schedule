// BaseDialog: con dos diálogos abiertos a la vez (la ficha de la mascota y encima la consulta), cada
// uno se anuncia con su propio título. Antes los dos usaban el id fijo "base-dialog-title" y el de
// encima tomaba el nombre del primero (lo encontró el recorrido de Playwright en e2e/).
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { AppProviders } from '../../helpers/render';
import BaseDialog from 'ui-component/extended/BaseDialog';

const noop = () => {};

describe('BaseDialog', () => {
  it('cada diálogo abierto tiene su propio nombre accesible, también anidados', () => {
    render(
      <AppProviders>
        <BaseDialog open title="Firulais · historia 1" onClose={noop} hideSubmit>
          <p>Ficha</p>
        </BaseDialog>
        <BaseDialog open title="Nueva consulta" onClose={noop}>
          <p>Formulario</p>
        </BaseDialog>
      </AppProviders>
    );
    // El de abajo queda oculto para el lector de pantalla mientras el de encima está abierto.
    const dialogs = screen.getAllByRole('dialog', { hidden: true });
    expect(dialogs).toHaveLength(2);
    const names = dialogs.map((element) => document.getElementById(element.getAttribute('aria-labelledby'))?.textContent);
    expect(names).toEqual(['Firulais · historia 1', 'Nueva consulta']);
    expect(screen.getByRole('dialog', { name: 'Nueva consulta' })).toBeInTheDocument();
  });
});
