export const programme = "Worship Unscripted Birmingham";
export const programmeBrief = `Make ${programme} the focus. Connect the topic to one specific part of the planned Christ-centred studio gathering, such as shared prayer, worship across churches, Scripture or fellowship. Name the programme in a natural sentence in the body and show how the reader can practise that idea this week. Vary the example with the topic. Avoid generic sales copy. Never invent an attendee, testimony, venue, confirmed date or open registration.`;

export function gatheringThought(topic:string){
 if(/hospitality|neighbour|lonel|welcom|christmas/i.test(topic))return "Who might be waiting for an invitation? We’re planning a small studio gathering where someone arriving alone can find a place to worship and pray with others.";
 if(/music|performance|sing|song/i.test(topic))return "When the last note fades, what will we carry home? We’re making room for prayer and quiet alongside the singing, so worship can shape the way we live all week.";
 if(/prayer|pray|silence/i.test(topic))return "What would you bring to God in a moment of quiet? Our vision is to make space for people from different churches to listen and pray together.";
 return "We’re bringing Christians from across Birmingham together for worship, prayer and Scripture in a small studio setting. What could that shared time with Jesus change about your week?";
}

// Used as the production brief for future ASAPH exports. No posting credentials required.
export function asaphBrief(topic:string,platform:"TikTok"|"YouTube Shorts"|"YouTube"){
 const thought=gatheringThought(topic);
 return {platform,topic,instructions:programmeBrief+" Start with a question rooted in the topic. Speak the full programme name and connect the answer to the gathering. Use the closing thought as inspiration. Never present generated scenes as footage from an event.",
  closingThought:thought,endCard:programme+"\nExplore our gathering plans",
  caption:programme+"\n"+thought+"\nExplore our gathering plans at https://worship-unscripted-birmingham.vercel.app/gatherings"};
}
