// BaseDialog: con dos diálogos abiertos a la vez (la ficha de la mascota y encima la consulta), cada
// uno se anuncia con su propio título. Antes los dos usaban el id fijo "base-dialog-title" y el de
// encima tomaba el nombre del primero, y la ✕ dentro del título sumaba "Cerrar" al nombre (los dos los
// encontró el recorrido de Playwright en e2e/).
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

  it('el nombre del diálogo es solo su título: la ✕ no forma parte de él', () => {
    render(
      <AppProviders>
        <BaseDialog open title="Editar usuario" onClose={noop}>
          <p>Formulario</p>
        </BaseDialog>
      </AppProviders>
    );
    // Chrome armaba el nombre con el título y la etiqueta de la ✕ ("Editar usuario Cerrar") porque el
    // botón estaba dentro del elemento que nombra al diálogo. jsdom no lo calcula así: se prueba que
    // la ✕ quede fuera del título.
    const dialog = screen.getByRole('dialog', { name: 'Editar usuario' });
    const title = document.getElementById(dialog.getAttribute('aria-labelledby'));
    const close = screen.getByRole('button', { name: 'Cerrar' });
    expect(title.textContent).toBe('Editar usuario');
    expect(title.contains(close)).toBe(false);
  });
});
