// Avatar de una persona con sus iniciales. El color sale de la paleta y es siempre el mismo para el
// mismo nombre (se elige por el texto), así se reconoce a la persona en listas y comentarios.
import PropTypes from 'prop-types';
import { Avatar, Tooltip } from '@mui/material';
import { initials } from 'utils/initials';

const COLORS = ['primary', 'secondary', 'success', 'info', 'warning'];
const SIZES = { small: 28, medium: 36, large: 48 };

const colorFor = (text) => COLORS[[...text].reduce((sum, char) => sum + char.codePointAt(0), 0) % COLORS.length];

export default function UserAvatar({ name = '', lastname = '', size = 'medium', showTooltip = false, sx }) {
  const fullName = `${name} ${lastname}`.trim();
  const color = colorFor(fullName || '?');
  const avatar = (
    <Avatar
      alt={fullName || 'Usuario'}
      sx={(theme) => ({
        width: SIZES[size],
        height: SIZES[size],
        fontSize: SIZES[size] / 2.6,
        fontWeight: 700,
        color: theme.vars.palette[color].contrastText,
        backgroundColor: theme.vars.palette[color].main,
        ...sx
      })}
    >
      {initials(name, lastname)}
    </Avatar>
  );
  return showTooltip && fullName ? <Tooltip title={fullName}>{avatar}</Tooltip> : avatar;
}

UserAvatar.propTypes = {
  name: PropTypes.string,
  lastname: PropTypes.string,
  size: PropTypes.oneOf(['small', 'medium', 'large']),
  showTooltip: PropTypes.bool,
  sx: PropTypes.object
};
