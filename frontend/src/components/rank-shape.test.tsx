import { render, screen } from '@testing-library/react-native';

import { colors } from '@/theme';

import { RankShape } from './rank-shape';

const hidden = { includeHiddenElements: true };

describe('RankShape', () => {
    it.each([
        ['none', null, null],
        ['half', 'half', { left: 0, width: '50%', height: '100%' }],
        ['proficient', 'proficient', { width: '100%', height: '100%' }],
        ['expertise', 'expertise', { width: 6, height: 6 }],
    ] as const)('draws %s as its own 12-point shape', async (_name, rank, fill) => {
        await render(<RankShape rank={rank} />);

        expect(screen.getByTestId('rank-shape', hidden)).toHaveStyle({
            width: 12,
            height: 12,
            borderColor: colors.structural,
        });

        if (fill) {
            expect(screen.getByTestId('rank-fill', hidden)).toHaveStyle({
                ...fill,
                backgroundColor: colors.structural,
            });
        } else {
            expect(screen.queryByTestId('rank-fill', hidden)).toBeNull();
        }
    });
});
