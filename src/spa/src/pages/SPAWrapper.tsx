import React from 'react';
import { AtlasThemeProvider } from '@diligentcorp/atlas-theme-mui';
import { lensThemeOptions } from '@diligentcorp/atlas-theme-mui/lib/themes/lens';

function SPAWrapper({ children }: { children: React.ReactNode }) {
    return (
        <AtlasThemeProvider themeOptions={lensThemeOptions}>
            {children}
        </AtlasThemeProvider>
    );
}

export default SPAWrapper;
