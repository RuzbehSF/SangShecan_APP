import { AdapterDateFnsJalali } from '@mui/x-date-pickers/AdapterDateFnsJalali';
import { toEnglishNumber, toPersianNumber } from '@/lib/utils/persian-utils';

/** Keep picker values Persian for display while accepting either Persian or Latin input. */
export class PersianDateFnsJalaliAdapter extends AdapterDateFnsJalali {
  constructor(options?: ConstructorParameters<typeof AdapterDateFnsJalali>[0]) {
    super(options);

    this.formatTokenMap = {
      ...this.formatTokenMap,
      yyyy: { sectionType: 'year' as const, contentType: 'digit' as const, maxLength: 4 },
    };

    const parse = this.parse;
    const formatByString = this.formatByString;

    this.parse = (value, format) =>
      parse(typeof value === 'string' ? toEnglishNumber(value) : '', format);
    this.formatByString = (value, format) => toPersianNumber(formatByString(value, format));
  }
}
