import { Redirect, useLocalSearchParams } from 'expo-router';

import { ComponentLibrary } from '@/screens/component-library';

/**
 * Shows every shared component with its variants, for checking them in the running app. It's a
 * development tool, so a release build sends anyone who finds the URL to the character list.
 * `?section=SheetPlate` shows that component alone; comma-separated names show a subset.
 */
export default function ComponentLibraryRoute() {
    const { section } = useLocalSearchParams<{ section?: string }>();

    if (!__DEV__) return <Redirect href="/" />;

    return <ComponentLibrary section={section} />;
}
