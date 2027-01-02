import type { ComponentType } from "react";

import { CommandBarChat } from "../command-bar-chat.tsx";

/** The box to write to the assistant stands here, in the middle of the bar. */
export const conversation: ComponentType | null = CommandBarChat;
