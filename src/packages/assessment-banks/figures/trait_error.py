"""Trait error by domain and threshold noise: mean and SD over the simulation seeds."""

import csv
import statistics as st
import sys
from collections import defaultdict
from pathlib import Path

import matplotlib

matplotlib.use('pdf')
import matplotlib.pyplot as plt  # noqa: E402

DATA = Path(__file__).parent.parent / 'tests' / 'sim' / 'sweep-20-seeds.csv'
INK, MUTE, GRID, ACCENT = '#16273D', '#5B6675', '#DDE1E7', '#C2185B'
NOISE = [0.0, 0.3, 0.6, 1.0]
SERIES = [  # domain, label, marker, dodge, label y
    ('sleep', 'Sleep', 'o', 0.012, 0.566),
    ('social', 'Social', 's', 0.004, 0.544),
    ('selfWorth', 'Self-worth', '^', -0.004, 0.522),
    ('trauma', 'Trauma', 'D', -0.012, 0.500),
    ('anxiety', 'Anxiety', 's', 0.004, 0.391),
    ('depression', 'Depression', 'o', -0.004, 0.367),
]

rmse = defaultdict(list)
with DATA.open() as f:
    for row in csv.DictReader(f):
        rmse[row['domain'], float(row['noise_sd'])].append(float(row['rmse']))

plt.rcParams.update(
    {
        'font.family': ['Arial', 'DejaVu Sans'],
        'font.size': 7.5,
        'pdf.fonttype': 42,
        'axes.linewidth': 0.6,
    }
)
fig, ax = plt.subplots(figsize=(90 / 25.4, 74 / 25.4))
for domain, label, mark, dodge, label_y in SERIES:
    color = ACCENT if domain in ('anxiety', 'depression') else INK
    mean = [st.mean(rmse[domain, x]) for x in NOISE]
    xs = [x + dodge for x in NOISE]
    ax.errorbar(
        xs,
        mean,
        yerr=[st.stdev(rmse[domain, x]) for x in NOISE],
        color=color,
        lw=1.1,
        elinewidth=0.6,
        capsize=1.4,
        capthick=0.6,
        marker=mark,
        ms=3.6,
        mfc='white' if mark in 's^' else color,
        mec=color,
        mew=0.9,
        zorder=3,
    )
    ax.annotate(
        label,
        (xs[-1] + 0.012, mean[-1]),
        (1.085, label_y),
        va='center',
        color=INK,
        arrowprops={'arrowstyle': '-', 'color': MUTE, 'lw': 0.4, 'shrinkA': 1, 'shrinkB': 2},
    )
ax.text(0.0, 0.474, 'Stop at SE 0.45', color=INK, weight='bold')
ax.text(0.17, 0.266, 'Stop at SE 0.32, after PHQ-9 or GAD-7', color=ACCENT, weight='bold')
ax.set(
    xlim=(-0.05, 1.05),
    ylim=(0.25, 0.60),
    xticks=NOISE,
    yticks=[0.3, 0.4, 0.5, 0.6],
    xlabel='Noise added to the item thresholds (SD)',
    ylabel='Error of the trait score (RMSE)',
)
ax.grid(axis='y', color=GRID, lw=0.5)
ax.set_axisbelow(True)
ax.spines[['top', 'right']].set_visible(False)
ax.tick_params(length=2.5, width=0.6, colors=INK)
fig.subplots_adjust(left=0.115, right=0.80, top=0.985, bottom=0.135)
fig.savefig(sys.argv[1] if len(sys.argv) > 1 else 'trait-error.pdf')
