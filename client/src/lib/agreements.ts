// The text of the extra agreements some plans need on top of the Terms of Service (a waiver).
// Which plan needs which agreement, its title, its version and how it is signed are in shared/catalog.json
// ("agreements"). When the text below changes, change that agreement's "version" in shared/catalog.json (for
// example "2027-01-05") and run `pnpm sync:catalog`. The version is saved with every acceptance, so each member's
// record says which text they agreed to.
//
// A section can be:
//   emphasis: true   shown in bold white. Used for the release wording, which Washington courts expect to stand
//                    out from the rest (capitals or bold, clear heading, signature below). Keep it.
//   ack: "..."       a tick box of its own under the section when the member signs (it replaces initials on paper).
//                    Only read for an agreement with "signature": "typed-name" in the catalog.
//
// The Custom Training Waiver is a starting draft written for Washington law (King County venue). It has not been
// reviewed by a lawyer. Have a Washington attorney review it, and bump the version with any change they make.

export interface AgreementSection {
  title: string;
  body: string;
  emphasis?: boolean;
  ack?: string;
}

/** What the member confirms, in capitals, directly above the typed name. Shown on the page and in the signing dialog. */
export const SIGNATURE_STATEMENT =
  "BY TICKING THE BOXES ABOVE, TYPING MY FULL LEGAL NAME BELOW AND SELECTING \"SIGN\", I AM SIGNING THIS RELEASE AND WAIVER OF LIABILITY ELECTRONICALLY. MY TYPED NAME IS MY SIGNATURE AND HAS THE SAME EFFECT AS A HANDWRITTEN ONE.";

export const AGREEMENT_TEXT: Record<string, AgreementSection[]> = {
  "custom-training-waiver": [
    {
      title: "ASSUMPTION OF RISK, RELEASE AND WAIVER OF LIABILITY, AND INDEMNITY AGREEMENT",
      emphasis: true,
      body: `STRENGTH TRAINING, BODYBUILDING AND NUTRITION COACHING

PLEASE READ CAREFULLY. THIS IS A LEGAL DOCUMENT. BY SIGNING IT YOU GIVE UP IMPORTANT LEGAL RIGHTS, INCLUDING THE RIGHT TO SUE FOR INJURIES CAUSED BY NEGLIGENCE.`,
    },
    {
      title: "Parties",
      body: `This Agreement is between the member who signs it (the "Client", "I", "me", "my") and Brandon Iwata and GGTrading LLC (together, the "Trainer"). It applies to Custom Training with Brandon and to every training or nutrition service the Trainer provides to me, now and in the future. It is separate from, and in addition to, the GG Trading Terms of Service.`,
    },
    {
      title: "1. Who is protected",
      body: `"Released Parties" means Brandon Iwata and GGTrading LLC, and GGTrading LLC's owners, members, managers, officers, employees, contractors, assistant coaches, volunteers, agents, insurers, successors and assigns.`,
    },
    {
      title: "2. The Activities",
      body: `"Activities" means all services and activities connected with the Trainer, including:

• resistance and strength training, powerlifting, Olympic-style weightlifting, bodybuilding and physique training, including maximal and near-maximal lifts, training to muscular failure, forced repetitions, and advanced intensity techniques;
• cardiovascular and conditioning work, mobility and stretching, posing practice, and self-assessments such as strength testing and body measurements;
• written or digital training programs, technique instruction and feedback, and review of photos or video I send;
• nutrition guidance, including calorie and macronutrient targets, meal planning suggestions, bulking and cutting phases, contest or photo-shoot preparation, hydration practices, and general information about dietary supplements;
• services delivered remotely by video, phone, app, email, text or any online platform, and all training and eating I do on my own based on the Trainer's guidance, at any location; and
• my use of any facility, equipment, free weights, machines, racks, benches, bars, bands, chains and accessories.`,
    },
    {
      title: "3. Voluntary participation. Not medical care",
      body: `My participation is voluntary, elective and recreational. I am free to choose another provider or not to take part at all. The Trainer is not a physician, physical therapist, psychologist, registered or certified dietitian, certified nutritionist, or other licensed health care provider, and does not hold itself out as one. The Trainer does not diagnose, treat, cure or prevent any disease, injury, or medical or mental health condition, and does not prescribe diets or supplements as treatment. Nothing the Trainer says or provides is medical, dietetic or psychological advice, and none of it replaces the advice of my own licensed health care providers. If the Trainer's guidance differs from my health care provider's advice, I will follow my provider.`,
    },
    {
      title: "4. My health and fitness to participate",
      body: `I represent that:

• I am at least 18 years old;
• I am physically and mentally able to take part in the Activities, and I know of no medical reason I should not;
• I have consulted a physician about taking part, or I have knowingly chosen not to, and I accept all risk of that choice;
• the information I give the Trainer about my health, injuries, medications and supplement use is and will stay complete and accurate; and
• I will tell the Trainer in writing, before I train again, about any change in my health, any new injury, pregnancy, any new medication, and any symptom such as chest pain, dizziness, fainting, unusual shortness of breath, or numbness.

I will stop any Activity at once, and tell the Trainer, if I feel pain, faintness, dizziness, chest discomfort or any unusual symptom. In an emergency I will call 911. The decision to start, continue or stop any exercise, lift, weight, diet or supplement is always mine.`,
    },
    {
      title: "5. Risks of the Activities",
      ack: "I have read and I understand the risks listed in section 5, including the risk of permanent disability and death.",
      body: `I understand that the Activities are strenuous and carry inherent and other risks that cannot be eliminated no matter how much care is taken. These risks include:

• muscle strains and tears; tendon and ligament ruptures (including pectoral, biceps, quadriceps, patellar and Achilles); joint dislocations; fractures; hernias; and nerve injuries;
• spinal injuries, including disc herniation, and head, neck and back injuries;
• being struck, pinned or crushed by a barbell, dumbbell, plate, machine or other equipment, including during a failed lift or a missed or failed spot;
• equipment failure, misuse or malfunction, and slips, trips, falls, and collisions with other people or objects;
• overexertion, overtraining, heat illness, dehydration, fainting, and rhabdomyolysis, which can cause kidney damage;
• abnormal blood pressure or heart rhythm, heart attack, stroke, aneurysm, and other cardiovascular events;
• risks of dietary change, including large calorie surpluses or deficits, rapid weight gain or loss, low body fat, restricted carbohydrate, sodium or water intake, electrolyte imbalance, digestive problems, hormonal and menstrual disruption, lowered immunity, fatigue, mood changes, and the onset or worsening of disordered eating or body image problems;
• risks of dietary supplements, including allergic reactions, contamination or mislabeling, interactions with medications, stimulant effects, and a positive result on a drug test;
• aggravation of conditions I have now, whether or not I know about them;
• risks specific to remote coaching: the Trainer is not physically present, cannot see or correct my technique in real time, cannot spot me, cannot respond to an emergency, and cannot inspect my equipment or training space; and
• PERMANENT DISABILITY, PARALYSIS AND DEATH.

These risks may be caused by my own acts or omissions, by the acts or omissions of others, by the condition of facilities or equipment, or BY THE NEGLIGENCE OF THE RELEASED PARTIES, including negligent instruction, programming, supervision, exercise selection, load selection, nutrition guidance, or failure to warn. This list is not complete, and other risks, known and unknown, exist.`,
    },
    {
      title: "6. EXPRESS ASSUMPTION OF RISK",
      emphasis: true,
      ack: "I assume all risks of the Activities, including the risk of injury caused by the negligence of the Released Parties (section 6).",
      body: `I KNOWINGLY AND VOLUNTARILY ASSUME ALL RISKS OF THE ACTIVITIES, KNOWN AND UNKNOWN, INCLUDING THE RISKS LISTED ABOVE AND THE RISK OF INJURY CAUSED BY THE NEGLIGENCE OF THE RELEASED PARTIES. I ACCEPT FULL RESPONSIBILITY FOR MY PARTICIPATION AND FOR ANY INJURY, ILLNESS, DISABILITY, DEATH OR PROPERTY LOSS THAT RESULTS.`,
    },
    {
      title: "7. RELEASE AND WAIVER OF LIABILITY, INCLUDING FOR NEGLIGENCE",
      emphasis: true,
      ack: "I release the Released Parties from liability and give up my right to sue them, even if their negligence causes my injury or death (section 7).",
      body: `TO THE FULLEST EXTENT PERMITTED BY WASHINGTON LAW, I RELEASE, WAIVE AND FOREVER DISCHARGE THE RELEASED PARTIES FROM ANY AND ALL CLAIMS, DEMANDS, LIABILITIES, DAMAGES, COSTS AND CAUSES OF ACTION OF ANY KIND ARISING OUT OF OR RELATED TO THE ACTIVITIES, INCLUDING CLAIMS FOR PERSONAL INJURY, ILLNESS, DISABILITY, DEATH, AND PROPERTY DAMAGE OR LOSS, WHETHER CAUSED BY THE NEGLIGENCE OF THE RELEASED PARTIES OR OTHERWISE. I UNDERSTAND THAT THIS MEANS I AM GIVING UP MY RIGHT TO SUE THE RELEASED PARTIES AND TO RECOVER MONEY FROM THEM IF I AM INJURED OR KILLED, EVEN IF THEIR NEGLIGENCE CAUSED IT.`,
    },
    {
      title: "8. PROMISE NOT TO SUE",
      emphasis: true,
      body: `I AGREE THAT I WILL NOT BRING OR TAKE PART IN ANY LAWSUIT, CLAIM OR OTHER PROCEEDING AGAINST ANY RELEASED PARTY FOR ANY CLAIM RELEASED IN THIS AGREEMENT. THIS AGREEMENT BINDS ME AND MY SPOUSE OR PARTNER, HEIRS, ESTATE, EXECUTORS, PERSONAL REPRESENTATIVES, GUARDIANS, ASSIGNS, AND ANYONE ELSE WHO COULD BRING A CLAIM BECAUSE OF MY INJURY OR DEATH.`,
    },
    {
      title: "9. INDEMNITY",
      emphasis: true,
      ack: "I agree to the indemnity in section 9, including where a claim arises from the negligence of the Released Parties.",
      body: `I AGREE TO DEFEND, INDEMNIFY AND HOLD HARMLESS THE RELEASED PARTIES FROM ALL CLAIMS, LIABILITIES, DAMAGES, JUDGMENTS, SETTLEMENTS AND EXPENSES, INCLUDING REASONABLE ATTORNEY FEES AND COSTS, ARISING OUT OF OR RELATED TO (A) MY PARTICIPATION IN THE ACTIVITIES, (B) MY ACTS OR OMISSIONS, (C) ANY INACCURATE OR INCOMPLETE INFORMATION I PROVIDE, OR (D) ANY CLAIM BROUGHT BY ME, ON MY BEHALF, OR BY ANYONE CLAIMING THROUGH ME IN BREACH OF THIS AGREEMENT. THIS INDEMNITY EXPRESSLY APPLIES EVEN WHERE THE CLAIM ARISES IN WHOLE OR IN PART FROM THE NEGLIGENCE OF THE RELEASED PARTIES, WHETHER SOLE OR CONCURRENT.`,
    },
    {
      title: "10. Limits of this release",
      body: `This Agreement does not release claims that Washington law does not allow to be released in advance, including claims for gross negligence or intentional misconduct. Everything else is released to the fullest extent the law allows.`,
    },
    {
      title: "11. Nutrition and supplements",
      body: `Any nutrition guidance is general, non-medical information for a healthy adult and is not individualized medical nutrition therapy. I am solely responsible for what I eat, drink and take. I will review any diet change, contest-preparation plan, or supplement with my physician before starting it, and I will read and follow product labels. The Trainer does not manufacture, test or guarantee any supplement or product and is not responsible for its contents, quality or effects, even if the Trainer mentioned or recommended it. If I have a food allergy, a medical condition affected by diet, or any history of disordered eating, I will tell my physician, and I will get my physician's approval before following any nutrition guidance.`,
    },
    {
      title: "12. Drugs and controlled substances",
      body: `The Trainer does not recommend, supply, administer, or advise on the use or dosing of anabolic steroids, hormones, prescription drugs, diuretics, or any controlled or prohibited substance. If I use any such substance, I do so entirely on my own decision and at my own risk, under whatever medical supervision I arrange, and any claim arising from that use is included in the release and indemnity above.`,
    },
    {
      title: "13. My responsibilities",
      body: `The Trainer is never physically present when I train. I am solely responsible for my technique, load selection, equipment, spotters and surroundings. I will use collars, safety bars, racks and competent spotters where appropriate, inspect equipment before I use it, and train within my limits.`,
    },
    {
      title: "14. Remote coaching and facilities",
      body: `All services are delivered remotely. The Trainer does not own, control or inspect any place where I train, including my home or gym, and makes no promise about the condition or safety of any facility or its equipment. Any waiver I sign with a gym or other facility is in addition to this Agreement and does not limit it.`,
    },
    {
      title: "15. No guarantee of results",
      body: `The Trainer has made no promise or guarantee about results, including strength gains, weight or fat loss, muscle gain, competition placing, or health outcomes. Results vary from person to person.`,
    },
    {
      title: "16. Emergencies",
      body: `If the Trainer believes during a live session that I need urgent help, I authorize the Trainer to call emergency services for me. I am responsible for all resulting costs. This authorization places no duty on the Released Parties to monitor me or to provide or arrange care.`,
    },
    {
      title: "17. Duration",
      body: `This Agreement takes effect when I sign it and stays in effect for every session, program and service the Trainer provides to me afterward, including after any pause, plan change or renewal, until replaced by a later agreement I sign.`,
    },
    {
      title: "18. Governing law and venue",
      body: `Washington law governs this Agreement, without regard to conflict-of-law rules. Any lawsuit related to this Agreement or the Activities must be filed in the state or federal courts located in King County, Washington, and I consent to the jurisdiction of those courts.`,
    },
    {
      title: "19. Severability",
      body: `If a court finds any part of this Agreement unenforceable, that part is to be limited or removed only as far as necessary, and the rest stays in full effect. I intend this Agreement to be as broad and inclusive as Washington law permits.`,
    },
    {
      title: "20. Entire agreement. Electronic signature",
      body: `This Agreement is the complete agreement on its subject and replaces any earlier statements about it. It can be changed only by a later version that I sign. I agree to sign electronically: my ticked boxes and my typed name are my signature and have the same effect as a handwritten signature. The Trainer accepts this Agreement by providing the services. I can read, save or print this Agreement at any time from this page.`,
    },
    {
      title: "ACKNOWLEDGMENT",
      emphasis: true,
      body: `I HAVE READ THIS ENTIRE AGREEMENT. I HAVE HAD ENOUGH TIME TO READ IT AND TO ASK QUESTIONS. I UNDERSTAND IT. I UNDERSTAND THAT IT IS A RELEASE OF LIABILITY AND A PROMISE NOT TO SUE, THAT I AM GIVING UP SUBSTANTIAL LEGAL RIGHTS, INCLUDING THE RIGHT TO SUE THE RELEASED PARTIES FOR INJURIES CAUSED BY THEIR NEGLIGENCE, AND THAT I AM SIGNING IT FREELY AND VOLUNTARILY, WITHOUT RELYING ON ANY PROMISE NOT WRITTEN HERE. MY SIGNATURE BELOW IS MY AGREEMENT TO THIS RELEASE AND WAIVER OF LIABILITY.`,
    },
  ],
};
