import type {
  League,
  LeagueId,
  PublicRoom,
  ViewerState,
} from "@auction/game-core";

export type LeagueSummary = Pick<
  League,
  "id" | "name" | "full" | "flag" | "rules" | "homeFlags"
> & {
  franchises: League["franchises"];
  playerCount: number;
};

export type RoomView = {
  room: PublicRoom;
  viewer: ViewerState;
};

export type CreateRoomPayload = {
  name: string;
  teamName?: string;
  franchiseId: string;
  settings: {
    leagueId: LeagueId;
    purse: number;
    timerSeconds: number;
    teamCount: number;
    auctionStyle: "duel" | "open";
    maxMembers: number;
    botFill: boolean;
  };
};
