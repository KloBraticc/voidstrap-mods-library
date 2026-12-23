import type { Engine } from 'voidstrap';
import { currentItems } from './topbar';
import { getSetting, setSetting, visibilityKey } from '../settings';

export function renderSettingsPage($: Engine, apply: () => void) {
  const { Box, Text, Card, Grid, Image, Toggle } = $.ui.resolve();
  const enabled = getSetting($, 'customNavigation');
  const width = Math.min(560, Math.max(260, $.window.get().width - 320));

  return (
    <Box width={width} horizontalAlignment="left" gap={8}>
      <Text text="UI Tweaks" size={30} bold={true} margin={0} />
      <Text text="Customize the top navigation bar." size={13} dim={true} margin={0} />
      <Card>
        <Grid columns={['*', 'Auto']} height={36}>
          <Text text="Custom navigation" size={15} bold={true} verticalAlignment="center" margin={0} />
          <Toggle
            key="custom-navigation"
            column={1}
            checked={enabled}
            verticalAlignment="center"
            margin={0}
            onChange={value => {
              setSetting($, 'customNavigation', value);
              apply();
              $.ui.refresh();
            }}
          />
        </Grid>
        <Text
          text="Show labels on hover. Navigation buttons remain available when this is off."
          size={12}
          dim={true}
          margin="0,3,0,0"
        />
      </Card>
      <Card title="Visible buttons">
        {currentItems().map(item => (
          <Grid key={item.id} columns={[24, '*', 'Auto']} height={30}>
            {item.asset && <Image src={item.asset} width={16} height={16} opacity={0.604} margin={0} verticalAlignment="center" />}
            <Text column={1} text={item.label} size={14} margin={0} verticalAlignment="center" />
            <Toggle
              key={'visible-' + item.id}
              column={2}
              checked={!getSetting($, visibilityKey(item.id))}
              margin={0}
              verticalAlignment="center"
              onChange={value => {
                setSetting($, visibilityKey(item.id), !value);
                apply();
                $.ui.refresh();
              }}
            />
          </Grid>
        ))}
      </Card>
    </Box>
  );
}
