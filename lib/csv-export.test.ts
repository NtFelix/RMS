import { buildCsvContent, downloadCsv, escapeCsvValue } from './csv-export';

describe('escapeCsvValue', () => {
  it('returns an empty string for null and undefined', () => {
    expect(escapeCsvValue(null)).toBe('');
    expect(escapeCsvValue(undefined)).toBe('');
  });

  it('returns plain strings and numbers including 0 without quotes', () => {
    expect(escapeCsvValue('')).toBe('');
    expect(escapeCsvValue('Miete Januar')).toBe('Miete Januar');
    expect(escapeCsvValue(0)).toBe('0');
    expect(escapeCsvValue(1250.5)).toBe('1250.5');
    expect(escapeCsvValue(-42)).toBe('-42');
  });

  it('quotes values containing commas', () => {
    expect(escapeCsvValue('Berlin, Mitte')).toBe('"Berlin, Mitte"');
  });

  it('quotes values containing double quotes and doubles internal quotes', () => {
    expect(escapeCsvValue('Haus "Nord"')).toBe('"Haus ""Nord"""');
  });

  it('quotes values containing line feeds and carriage returns', () => {
    expect(escapeCsvValue('Zeile 1\nZeile 2')).toBe('"Zeile 1\nZeile 2"');
    expect(escapeCsvValue('Zeile 1\rZeile 2')).toBe('"Zeile 1\rZeile 2"');
    expect(escapeCsvValue('Zeile 1\r\nZeile 2')).toBe('"Zeile 1\r\nZeile 2"');
  });

  it('handles combinations of special characters', () => {
    expect(escapeCsvValue('A, "B"\r\nC')).toBe('"A, ""B""\r\nC"');
  });
});

describe('buildCsvContent', () => {
  it('escapes both header labels and row cells and joins with commas and newlines', () => {
    const csv = buildCsvContent(
      ['Name', 'Notiz, "intern"', 'Betrag'],
      [
        ['Max Mustermann', 'Miete\r\nJanuar', 850],
        ['Erika, Muster', null, 0],
        [undefined, 'Sonder "Fall"', '1200'],
      ]
    );

    expect(csv).toBe(
      [
        'Name,"Notiz, ""intern""",Betrag',
        'Max Mustermann,"Miete\r\nJanuar",850',
        '"Erika, Muster",,0',
        ',"Sonder ""Fall""",1200',
      ].join('\n')
    );
  });

  it('returns only the header row when rows are empty', () => {
    expect(buildCsvContent(['A', 'B'], [])).toBe('A,B');
  });
});

describe('downloadCsv', () => {
  let originalBlob: typeof Blob;
  let originalCreateObjectURL: typeof URL.createObjectURL;
  let originalRevokeObjectURL: typeof URL.revokeObjectURL;
  let capturedBlobParts: BlobPart[];
  let capturedBlobOptions: BlobPropertyBag | undefined;

  beforeEach(() => {
    jest.useFakeTimers();
    originalBlob = global.Blob;
    originalCreateObjectURL = global.URL.createObjectURL;
    originalRevokeObjectURL = global.URL.revokeObjectURL;
    capturedBlobParts = [];
    capturedBlobOptions = undefined;

    class MockBlob {
      constructor(parts: BlobPart[], options?: BlobPropertyBag) {
        capturedBlobParts = parts;
        capturedBlobOptions = options;
      }
    }

    // @ts-expect-error - lightweight Blob mock for inspecting constructor args
    global.Blob = MockBlob;
    global.URL.createObjectURL = jest.fn(() => 'blob:mock-csv-url');
    global.URL.revokeObjectURL = jest.fn();
  });

  afterEach(() => {
    jest.runOnlyPendingTimers();
    jest.useRealTimers();
    global.Blob = originalBlob;
    global.URL.createObjectURL = originalCreateObjectURL;
    global.URL.revokeObjectURL = originalRevokeObjectURL;
    jest.restoreAllMocks();
  });

  it('prepends UTF-8 BOM by default, attaches and removes the anchor, and revokes the URL after 1000ms', () => {
    const appendSpy = jest.spyOn(document.body, 'appendChild');
    const removeSpy = jest.spyOn(document.body, 'removeChild');
    const clickSpy = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    downloadCsv('Name,Ort\nHaus A,München', 'haeuser_export.csv');

    expect(capturedBlobParts).toEqual(['\uFEFFName,Ort\nHaus A,München']);
    expect(capturedBlobOptions).toEqual({ type: 'text/csv;charset=utf-8;' });
    expect(global.URL.createObjectURL).toHaveBeenCalledTimes(1);

    expect(appendSpy).toHaveBeenCalledTimes(1);
    const anchor = appendSpy.mock.calls[0][0] as HTMLAnchorElement;
    expect(anchor.tagName).toBe('A');
    expect(anchor.href).toBe('blob:mock-csv-url');
    expect(anchor.download).toBe('haeuser_export.csv');

    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(removeSpy).toHaveBeenCalledWith(anchor);
    expect(document.body.contains(anchor)).toBe(false);

    expect(global.URL.revokeObjectURL).not.toHaveBeenCalled();
    jest.advanceTimersByTime(999);
    expect(global.URL.revokeObjectURL).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(global.URL.revokeObjectURL).toHaveBeenCalledWith('blob:mock-csv-url');
  });

  it('omits the UTF-8 BOM when includeBom is false', () => {
    jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    downloadCsv('A,B\n1,2', 'plain.csv', { includeBom: false });

    expect(capturedBlobParts).toEqual(['A,B\n1,2']);
    expect(capturedBlobOptions).toEqual({ type: 'text/csv;charset=utf-8;' });
  });

  it('still removes the anchor and schedules revokeObjectURL if link.click throws', () => {
    const removeSpy = jest.spyOn(document.body, 'removeChild');
    jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {
      throw new Error('click failed');
    });

    expect(() => downloadCsv('A\n1', 'fail.csv')).toThrow('click failed');
    expect(removeSpy).toHaveBeenCalledTimes(1);

    jest.advanceTimersByTime(1000);
    expect(global.URL.revokeObjectURL).toHaveBeenCalledWith('blob:mock-csv-url');
  });
});
