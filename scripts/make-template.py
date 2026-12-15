"""Build the browser's editable review templates on a Hanword 2020 blank."""
from argparse import ArgumentParser
from pathlib import Path
from zipfile import ZipFile

from hwpx import HwpxDocument

ROOT = Path(__file__).resolve().parents[1]
BASE = ROOT / 'scripts' / 'hanword-2020-blank.hwpx'
MARKERS = [
    ('STUDIO_KIND', 14, True, '#284A96'),
    ('STUDIO_TITLE', 28, True, '#14233C'),
    ('STUDIO_META', 11, False, '#42526F'),
    ('STUDIO_NOTICE', 10, False, '#70471C'),
    ('STUDIO_TOC_HEADER', 17, True, '#223961'),
    ('STUDIO_TOC_LINE', 11, False, '#425570'),
    ('STUDIO_HEADING', 15, True, '#284A96'),
    ('STUDIO_BODY', 11, False, '#222C3B'),
    ('STUDIO_SUBHEAD', 10, True, '#354B71'),
    ('STUDIO_FIGURE', 10, False, '#222C3B'),
]
HEADER_MARKERS = {'STUDIO_HEADING', 'STUDIO_SUBHEAD', 'STUDIO_TOC_HEADER'}
# Photos and their captions sit centred; a photo keeps to the caption below it.
CENTERED_MARKERS = {'STUDIO_FIGURE'}
FORMATS = {
    'studio': ('맑은 고딕', 150, 28, (6803, 6803, 5400, 5100, 2500, 2700)),
    'digital': ('바탕', 140, 20, (5669, 5669, 2835, 2835, 2835, 2835)),
    'kfta': ('휴먼명조', 140, 25, (7087, 5669, 5669, 5669, 2500, 2700)),
}

parser = ArgumentParser(description=__doc__)
parser.add_argument('variants', nargs='*', metavar='VARIANT')
variants = parser.parse_args().variants or FORMATS
for variant in variants:
    if variant not in FORMATS:
        parser.error('variant must be one of: ' + ', '.join(FORMATS))
    font, line_spacing, title_size, margins = FORMATS[variant]
    target = ROOT / 'src' / f'{variant}.hwpx'
    left, right, top, bottom, header, footer_margin = margins
    with HwpxDocument.open(BASE) as doc:
        section = doc.sections[0]
        section.properties.set_page_margins(left=left, right=right, top=top, bottom=bottom, header=header, footer=footer_margin)
        for marker, size, bold, color in MARKERS:
            prev, after = (900, 430) if marker in {'STUDIO_HEADING', 'STUDIO_TOC_HEADER'} else (0, 440)
            if marker == 'STUDIO_TITLE':
                prev, after, size = 500, 1200, title_size
            if variant == 'digital' and marker != 'STUDIO_TITLE':
                prev, after = min(prev, 540), min(after, 260)
            paragraph_margins = {'prev': prev, 'next': after}
            if variant == 'kfta' and marker == 'STUDIO_BODY':
                paragraph_margins['intent'] = 1000
            paragraph_format = doc.styles.ensure_paragraph_format(
                alignment='CENTER' if marker in CENTERED_MARKERS else 'LEFT',
                margins=paragraph_margins,
                line_spacing=line_spacing,
                break_setting={'keep_with_next': marker in HEADER_MARKERS | CENTERED_MARKERS},
            )
            paragraph = doc.add_paragraph(marker, para_pr_id_ref=paragraph_format, inherit_style=False)
            paragraph.runs[-1].set_format(font=font, size=size, bold=bold, color=color if variant == 'studio' else '#000000')
        table = doc.add_table(2, 4, width=45500)
        table.set_column_widths((0.8, 1.35, 2, 2))
        for row in range(2):
            for column in range(4):
                table.set_cell_text(row, column, f'STUDIO_CELL_{row}_{column}')
                run = table.cell(row, column).paragraphs[0].runs[0]
                run.set_format(font=font, size=9, bold=row == 0, color='#223961' if variant == 'studio' else '#000000')
        footer = section.properties.set_footer_text('연구대회 작업실 · ' if variant == 'studio' else '쪽 ')
        footer.add_page_number_field()
        doc.save(target)
    with ZipFile(BASE) as before, ZipFile(target) as after:
        assert before.read('version.xml') == after.read('version.xml')
