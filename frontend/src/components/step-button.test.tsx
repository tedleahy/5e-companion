import { render, screen, userEvent } from '@testing-library/react-native';

import { StepButton } from './step-button';

describe('StepButton', () => {
    it.each([
        ['large', 52],
        ['small', 40],
    ] as const)('takes a step at the %s size', async (size, width) => {
        const onPress = jest.fn();
        await render(<StepButton sign="+" label="One more" size={size} onPress={onPress} />);
        const button = screen.getByRole('button', { name: 'One more' });
        await userEvent.press(button);

        expect(onPress).toHaveBeenCalledTimes(1);

        expect(button).toHaveStyle({ width, height: width });
    });

    it('takes no step while disabled', async () => {
        const onPress = jest.fn();
        await render(<StepButton sign="+" label="One more" disabled onPress={onPress} />);
        const button = screen.getByRole('button', { name: 'One more' });
        await userEvent.press(button);

        expect(onPress).not.toHaveBeenCalled();

        expect(button).toBeDisabled();
    });
});
