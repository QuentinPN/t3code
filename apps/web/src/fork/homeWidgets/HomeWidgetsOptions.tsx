import { useGT, useMessages } from "gt-react";
import { ChevronDownIcon, ChevronUpIcon } from "lucide-react";

import { Button } from "../../components/ui/button";
import { Switch } from "../../components/ui/switch";
import { SettingsRow } from "../../components/settings/settingsLayout";
import {
  HOME_WIDGET_TITLES,
  moveHomeWidget,
  saveHomeWidgetsSettings,
  useHomeWidgetsSettings,
  type HomeWidgetId,
} from "./config";

/** Which home widgets show, and in what order, under the extension's row. */
export function HomeWidgetsOptions() {
  const gt = useGT();
  const m = useMessages();
  const settings = useHomeWidgetsSettings();
  const toggle = (id: HomeWidgetId, on: boolean) =>
    saveHomeWidgetsSettings(settings, {
      off: on ? settings.off.filter((other) => other !== id) : [...settings.off, id],
    });

  return settings.order.map((id, index) => {
    const title = m(HOME_WIDGET_TITLES[id]);
    return (
      <SettingsRow
        key={id}
        title={title}
        control={
          <div className="flex items-center gap-1">
            <Button
              size="icon-xs"
              variant="ghost-muted"
              aria-label={gt`Move ${{ title }} up`}
              disabled={index === 0}
              onClick={() =>
                saveHomeWidgetsSettings(settings, {
                  order: moveHomeWidget(settings.order, id, -1),
                })
              }
            >
              <ChevronUpIcon />
            </Button>
            <Button
              size="icon-xs"
              variant="ghost-muted"
              aria-label={gt`Move ${{ title }} down`}
              disabled={index === settings.order.length - 1}
              onClick={() =>
                saveHomeWidgetsSettings(settings, {
                  order: moveHomeWidget(settings.order, id, 1),
                })
              }
            >
              <ChevronDownIcon />
            </Button>
            <Switch
              checked={!settings.off.includes(id)}
              onCheckedChange={(checked) => toggle(id, Boolean(checked))}
              aria-label={title}
            />
          </div>
        }
      />
    );
  });
}
