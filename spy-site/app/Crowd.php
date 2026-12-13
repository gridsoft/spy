<?php
declare(strict_types=1);

/**
 * Plays a whole detective round in advance: where the places are, who looks like
 * what, where everybody stands at each step, and at which steps the spy does a
 * job. The phone only receives these steps a few at a time. It is never told how
 * many jobs there are, or who the spy is, until the round ends.
 *
 * Every alarm brings one clue: whether the spy has a hat, a bag or sunglasses.
 * People in the crowd say it, and sometimes one of them lies. A lie is said only
 * once and the truth at least twice. After three alarms there are no new clues.
 *
 * Every round is different: the places get new spots and the spy gets a new
 * number of jobs. Cities have a surprise once in every round, for a few steps
 * right after an alarm. The spy does no job while it lasts. When even a detective
 * with a perfect memory could not win, the spy has to do one more job, or the
 * round is thrown away.
 */
class Crowd
{
    /**
     * beat = length of one step in ms, late = how many steps after the job the alarm comes, rest = steps from an alarm
     * to the next job, cover = people the spy likes to have around, points = for catching the spy, surprise = how many
     * steps it lasts, lies = how many of 100 clues come with a lie.
     */
    const LEVELS = [
        'relaxed' => ['people' => 12, 'beat' => 1700, 'late' => 0, 'rest' => 4, 'cover' => 2, 'points' => 1, 'surprise' => 4, 'lies' => 50],
        'normal'  => ['people' => 14, 'beat' => 1350, 'late' => 0, 'rest' => 5, 'cover' => 3, 'points' => 2, 'surprise' => 5, 'lies' => 70],
        'expert'  => ['people' => 16, 'beat' => 1150, 'late' => 2, 'rest' => 5, 'cover' => 3, 'points' => 3, 'surprise' => 6, 'lies' => 90],
    ];

    /** Must match assets/stages.js. more = extra people, jobs = fewest and most jobs, bonus = extra points, surprise = what happens once in a round. */
    const STAGES = [
        // Rome
        1 => ['cols' => 5, 'rows' => 7, 'more' => 0, 'jobs' => [3, 3], 'bonus' => 0, 'exit' => 'scooter',
            'places' => ['gelato', 'column', 'fountain', 'cafe']],
        // Venice
        2 => ['cols' => 6, 'rows' => 7, 'more' => 1, 'jobs' => [2, 4], 'bonus' => 1, 'exit' => 'gondola', 'surprise' => 'fog',
            'places' => ['belltower', 'masks', 'glass', 'telescope', 'fish']],
        // Paris
        3 => ['cols' => 6, 'rows' => 7, 'more' => 1, 'jobs' => [2, 5], 'bonus' => 2, 'exit' => 'metro', 'surprise' => 'lights',
            'places' => ['tickets', 'clock', 'bakery', 'easel', 'bench', 'poster']],
        // London
        4 => ['cols' => 6, 'rows' => 7, 'more' => 2, 'jobs' => [3, 4], 'bonus' => 3, 'exit' => 'bus', 'surprise' => 'umbrellas',
            'places' => ['phonebox', 'guard', 'tea', 'raven', 'sherlock']],
        // Amsterdam
        5 => ['cols' => 6, 'rows' => 7, 'more' => 2, 'jobs' => [2, 5], 'bonus' => 4, 'exit' => 'bike', 'surprise' => 'bikes',
            'places' => ['tulips', 'cheese', 'windmill', 'clogs', 'sunflowers', 'catboat']],
        // Berlin
        6 => ['cols' => 6, 'rows' => 7, 'more' => 2, 'jobs' => [3, 5], 'bonus' => 5, 'exit' => 'balloon', 'surprise' => 'backwards',
            'places' => ['wall', 'bear', 'sausage', 'trabant', 'worldclock', 'checkpoint']],
        // Prague
        7 => ['cols' => 6, 'rows' => 7, 'more' => 3, 'jobs' => [3, 5], 'bonus' => 6, 'exit' => 'tram', 'surprise' => 'golem',
            'places' => ['astroclock', 'golem', 'puppets', 'robot', 'pastry', 'knight']],
        // Vienna
        8 => ['cols' => 6, 'rows' => 7, 'more' => 3, 'jobs' => [2, 5], 'bonus' => 7, 'exit' => 'carriage', 'surprise' => 'waltz',
            'places' => ['cake', 'piano', 'strauss', 'horse', 'wheel', 'snowglobe']],
        // Athens
        9 => ['cols' => 6, 'rows' => 7, 'more' => 3, 'jobs' => [3, 6], 'bonus' => 8, 'exit' => 'ferry', 'surprise' => 'hats',
            'places' => ['owl', 'vase', 'socrates', 'olive', 'podium', 'gears']],
        // Istanbul
        10 => ['cols' => 6, 'rows' => 7, 'more' => 3, 'jobs' => [2, 5], 'bonus' => 9, 'exit' => 'wings', 'surprise' => 'sale',
            'places' => ['carpets', 'dondurma', 'lamps', 'tombili', 'medusa', 'simit']],
        // Cairo
        11 => ['cols' => 6, 'rows' => 7, 'more' => 3, 'jobs' => [3, 5], 'bonus' => 10, 'exit' => 'felucca', 'surprise' => 'mummies',
            'places' => ['sphinx', 'mummy', 'tutmask', 'hiero', 'koshari', 'senet']],
        // Petra
        12 => ['cols' => 6, 'rows' => 7, 'more' => 3, 'jobs' => [3, 6], 'bonus' => 11, 'exit' => 'camel', 'surprise' => 'caravan',
            'places' => ['urn', 'sandbottle', 'channel', 'theatre', 'disguise', 'incense']],
    ];

    const LONGEST = 150000; // ms, a round that would take longer is thrown away
    const PATIENCE = 7;     // steps the spy may need more than 'rest', or it would get boring
    const SIGNS = ['hat', 'bag', 'glasses']; // what a clue can be about
    const SUSPECTS = 2;     // at most this many people may have been at every job

    private array $level;
    private array $stage;
    private array $places = []; // name => [row, column]
    private array $cells = []; // every spot a person can stand on
    private array $taken = []; // spot number => person, spots are numbered row by row
    private array $solid = []; // spot number of every place
    private array $near = []; // spot number => the spots around it
    private array $far = []; // goal => spot number => distance, squared
    private array $people = [];
    private array $couples = []; // who dances with whom

    private function __construct(array $level, array $stage)
    {
        $this->level = $level;
        $this->stage = $stage;
        foreach ($this->grid() as [$r, $c]) {
            foreach ($this->grid() as [$y, $x]) {
                if (max(abs($y - $r), abs($x - $c)) === 1) {
                    $this->near[$this->number($r, $c)][] = $this->number($y, $x);
                }
            }
        }
    }

    private function number(int $r, int $c): int
    {
        return $r * $this->stage['cols'] + $c;
    }

    /**
     * Each step: p = where everybody stands, e = the alarm of this place, c = the true clue that comes with it: [sign, has it],
     * l = somebody also says the opposite, as the 1st, 2nd or 3rd of three, s = surprise.
     * there = who stood next to each job, jobs = the steps of the jobs,
     * first = the step of the first alarm, last = the step of the escape
     * @return array{spy:int, places:array, exit:string, looks:array, steps:array, there:array, jobs:array, first:int, last:int}
     */
    public static function round(string $level, int $stage): array
    {
        do {
            $round = (new self(self::LEVELS[$level], self::STAGES[$stage]))->play();
        } while ($round === null);
        return $round;
    }

    /**
     * The same round, but nobody can tell a friend who it was: the square may be mirrored, the people wear other
     * colours, and they come in another order. Who has a hat, a bag or sunglasses stays the same, so every clue still fits.
     */
    public static function disguise(array $plan): array
    {
        $mix = function (array $list): array {
            for ($i = count($list) - 1; $i > 0; $i--) {
                $j = random_int(0, $i);
                [$list[$i], $list[$j]] = [$list[$j], $list[$i]];
            }
            return $list;
        };
        $size = self::STAGES[$plan['stage']];
        [$upside, $mirror] = [random_int(0, 1), random_int(0, 1)];
        $turn = function (array $spot) use ($size, $upside, $mirror): array {
            return [$upside ? $size['rows'] - 1 - $spot[0] : $spot[0], $mirror ? $size['cols'] - 1 - $spot[1] : $spot[1]];
        };
        $order = $mix(range(0, count($plan['looks']) - 1)); // new number => old number
        $coats = $mix(range(0, 7));
        $heads = array_merge($mix([0, 1]), $mix([2, 3, 4])); // hair stays hair, and a hat stays a hat
        $plan['places'] = array_map($turn, $plan['places']);
        foreach ($plan['steps'] as &$step) {
            $step['p'] = array_map(function ($old) use ($step, $turn) { return $turn($step['p'][$old]); }, $order);
        }
        unset($step);
        $plan['looks'] = array_map(function ($old) use ($plan, $coats, $heads) {
            [$coat, $head, , , , $glasses, $bag] = $plan['looks'][$old];
            return [$coats[$coat], $heads[$head], random_int(0, 3), random_int(0, 4), ($coats[$coat] + 2 + random_int(0, 4)) % 8, $glasses, $bag];
        }, $order);
        $plan['spy'] = array_search($plan['spy'], $order, true);
        unset($plan['there']);
        return $plan;
    }

    /** Harder level and later stage are worth more. Catching the spy with the first arrest doubles it. */
    public static function points(string $level, int $stage): int
    {
        return self::LEVELS[$level]['points'] + self::STAGES[$stage]['bonus'];
    }

    /** How many stars open the next city. Must match assets/game.js. */
    public static function needs(int $stage): int
    {
        return min(36, 12 + 6 * $stage);
    }

    private function grid(): array
    {
        $all = [];
        for ($r = 0; $r < $this->stage['rows']; $r++) {
            for ($c = 0; $c < $this->stage['cols']; $c++) {
                $all[] = [$r, $c];
            }
        }
        return $all;
    }

    /** Gives every place a spot: never in a corner, never next to another place. */
    private function layOut(): void
    {
        $names = array_merge($this->stage['places'], [$this->stage['exit']]);
        do {
            $this->places = [];
            foreach ($this->mixed($this->grid()) as [$r, $c]) {
                $corner = ($r === 0 || $r === $this->stage['rows'] - 1) && ($c === 0 || $c === $this->stage['cols'] - 1);
                $alone = true;
                foreach ($this->places as $spot) {
                    $alone = $alone && max(abs($spot[0] - $r), abs($spot[1] - $c)) > 1;
                }
                if (!$corner && $alone && count($this->places) < count($names)) {
                    $this->places[$names[count($this->places)]] = [$r, $c];
                }
            }
        } while (count($this->places) < count($names));
    }

    private function play(): ?array
    {
        $this->layOut();
        $this->cells = array_values(array_filter($this->grid(), function ($cell) {
            return !in_array($cell, $this->places, true);
        }));
        $level = $this->level;
        $count = $level['people'] + $this->stage['more'];
        foreach (array_slice($this->mixed($this->cells), 0, $count) as $id => [$r, $c]) {
            $this->people[$id] = ['r' => $r, 'c' => $c, 'goal' => null, 'linger' => random_int(0, 3), 'stuck' => 0];
            $this->taken[$this->number($r, $c)] = $id;
        }
        foreach ($this->places as [$r, $c]) {
            $this->solid[$this->number($r, $c)] = true;
        }
        $spy = random_int(0, $count - 1);
        [$fewest, $most] = $this->stage['jobs'];
        $wanted = random_int($fewest, $most);
        $open = $this->stage['places']; // where the spy has not been yet
        $job = $this->next($spy, $open, 1); // the first one is the nearest, so something happens soon
        $looks = $this->looks($count);
        $signs = self::SIGNS;

        $steps = [['p' => $this->positions(), 'e' => null]];
        $suspects = array_keys($this->people);
        $alarms = []; // step => place and clue
        $there = $at = [];
        $ready = 3; // from this step on the spy may do the next job
        $waited = 0;
        // The surprise comes right after the alarm of one of the jobs that every round has, while the detective asks around.
        $before = isset($this->stage['surprise']) ? random_int(1, $fewest) : 0;
        $from = $until = 0;

        for ($step = 1; $step * $level['beat'] < self::LONGEST; $step++) {
            if ($step > $ready + self::PATIENCE) {
                return null;
            }
            $surprise = $step >= $from && $step < $until;
            if ($surprise && $this->upset($step - $from, $steps, $from)) {
                $steps[] = ['p' => $this->positions(), 'e' => null, 's' => 1];
                continue;
            }
            $now = null;
            foreach ($this->mixed(array_keys($this->people)) as $id) {
                if ($id !== $spy) {
                    $this->stroll($id);
                    continue;
                }
                // The spy walks like everybody else, only the goals are chosen on purpose.
                $me = &$this->people[$spy];
                if ($this->beside([$me['r'], $me['c']], $job)) {
                    $enough = count($this->crowdAt($job)) - 1 >= $level['cover'];
                    if ($step >= $ready && ($enough || ++$waited > ($there ? 3 : 1))) {
                        $now = $job;
                    }
                } else {
                    if (!($me['goal'] && $this->beside($me['goal'], $job))) {
                        $me['goal'] = $this->spotBeside($job, true);
                        $me['linger'] = min($me['linger'], 1);
                    }
                    $this->stroll($spy);
                }
                unset($me);
            }
            // Everybody has moved before anyone looks, so the spy must still be there.
            if ($now !== null) {
                $at[] = $step;
                if ($now === $this->stage['exit']) {
                    $steps[] = ['p' => $this->positions(), 'e' => $now];
                    return ['spy' => $spy, 'places' => $this->places, 'exit' => $now, 'looks' => $looks, 'steps' => $steps,
                        'there' => $there, 'jobs' => $at, 'first' => array_key_first($alarms), 'last' => $step];
                }
                $alarm = $step + $level['late'];
                $there[] = $this->crowdAt($now);
                $suspects = array_intersect($suspects, end($there));
                $alarms[$alarm] = ['e' => $now] + $this->clue($looks, $spy, $suspects, $signs);
                $ready = $alarm + $level['rest'];
                if (--$before === 0) {
                    $from = $alarm + 1;
                    $until = $from + $level['surprise'];
                    $ready = $until + 1;
                }
                $waited = 0;
                $open = array_values(array_diff($open, [$now]));
                if (count($there) >= $wanted && count($suspects) > self::SUSPECTS) {
                    if (count($there) >= $most) {
                        return null; // too many people were at every job, nobody could solve this
                    }
                    $wanted++;
                }
                $job = count($there) < $wanted ? $this->next($spy, $open, 2) : $this->stage['exit'];
                $this->people[$spy]['goal'] = null;
                $this->people[$spy]['linger'] = random_int(0, 2);
            }
            $steps[] = ['p' => $this->positions()] + ($alarms[$step] ?? ['e' => null]) + ($surprise ? ['s' => 1] : []);
        }
        return null; // the spy got stuck in the crowd: start over
    }

    /** One of the $choice nearest places. */
    private function next(int $spy, array $open, int $choice): string
    {
        $open = $this->mixed($open);
        usort($open, function ($a, $b) use ($spy) {
            return $this->walk($this->people[$spy], $a) <=> $this->walk($this->people[$spy], $b);
        });
        return $open[random_int(0, min($choice, count($open)) - 1)];
    }

    /** Coat, head, skin, hair, colour of the hat, sunglasses, bag. No two people have the same coat and head. The pictures are in assets/game.js. */
    private function looks(int $count): array
    {
        $all = [];
        for ($i = 0; $i < 40; $i++) {
            $coat = intdiv($i, 5);
            $all[] = [$coat, $i % 5, random_int(0, 3), random_int(0, 4), ($coat + 2 + random_int(0, 4)) % 8, random_int(0, 1), random_int(0, 1)];
        }
        return array_slice($this->mixed($all), 0, $count);
    }

    public static function has(array $look, string $sign): bool
    {
        return $sign === 'hat' ? $look[1] >= 2 : $look[$sign === 'glasses' ? 5 : 6] === 1; // heads 0 and 1 are only hair
    }

    /** The first clue tells the least, so it never gives the spy away when it can be helped. The next ones tell the most. */
    private function clue(array $looks, int $spy, array $suspects, array &$signs): array
    {
        if (!$signs) {
            return [];
        }
        $fit = [];
        foreach ($this->mixed($signs) as $sign) {
            $fit[$sign] = count(array_filter($suspects, function ($id) use ($looks, $spy, $sign) {
                return self::has($looks[$id], $sign) === self::has($looks[$spy], $sign);
            }));
        }
        $sign = array_search(count($signs) === count(self::SIGNS) ? max($fit) : min($fit), $fit, true);
        $signs = array_values(array_diff($signs, [$sign]));
        return ['c' => [$sign, self::has($looks[$spy], $sign)]] + (random_int(1, 100) <= $this->level['lies'] ? ['l' => random_int(1, 3)] : []);
    }

    /** The surprises that move people around. The others only change what the phone shows, and then everybody walks on. */
    private function upset(int $turn, array $steps, int $from): bool
    {
        switch ($this->stage['surprise']) {
            case 'waltz':
                $this->waltz($turn);
                return true;
            case 'bikes': // everybody jumps aside
                foreach ($this->mixed(array_keys($this->people)) as $id) {
                    $here = $this->number($this->people[$id]['r'], $this->people[$id]['c']);
                    $free = array_values(array_filter($this->near[$here], function ($spot) {
                        return !isset($this->taken[$spot]) && !isset($this->solid[$spot]);
                    }));
                    if ($free) {
                        $this->move($id, $free[random_int(0, count($free) - 1)]);
                    }
                }
                return true;
            case 'backwards': // everybody walks back the way they came
                $this->taken = [];
                foreach ($steps[max(0, $from - 2 - $turn)]['p'] as $id => [$r, $c]) {
                    $this->people[$id] = ['r' => $r, 'c' => $c, 'goal' => null, 'linger' => random_int(0, 2), 'stuck' => 0];
                    $this->taken[$this->number($r, $c)] = $id;
                }
                return true;
            case 'sale': // everybody hurries to the carpets. Whoever is nearest goes first and makes room for the others.
                $order = $this->mixed(array_keys($this->people));
                usort($order, function ($a, $b) {
                    return $this->walk($this->people[$a], 'carpets') <=> $this->walk($this->people[$b], 'carpets');
                });
                foreach ($order as $id) {
                    $p = $this->people[$id];
                    $this->people[$id] = ['goal' => null, 'linger' => random_int(0, 2), 'stuck' => 0] + $p;
                    if ($this->walk($p, 'carpets') > 1 || random_int(0, 2) === 0) {
                        $this->move($id, $this->number(...$this->firstStep([$p['r'], $p['c']], $this->spotBeside('carpets', true))));
                    }
                }
                return true;
        }
        return false;
    }

    private function move(int $id, int $spot): void
    {
        unset($this->taken[$this->number($this->people[$id]['r'], $this->people[$id]['c'])]);
        $this->taken[$spot] = $id;
        $this->people[$id]['r'] = intdiv($spot, $this->stage['cols']);
        $this->people[$id]['c'] = $spot % $this->stage['cols'];
    }

    private function positions(): array
    {
        return array_map(function ($p) {
            return [$p['r'], $p['c']];
        }, $this->people);
    }

    private function beside(array $spot, string $place): bool
    {
        [$r, $c] = $this->places[$place];
        return max(abs($spot[0] - $r), abs($spot[1] - $c)) === 1;
    }

    /** Who stands next to a place right now. */
    private function crowdAt(string $place): array
    {
        return array_keys(array_filter($this->people, function ($p) use ($place) {
            return $this->beside([$p['r'], $p['c']], $place);
        }));
    }

    /** How many steps a person is away from a place. */
    private function walk(array $person, string $place): int
    {
        [$r, $c] = $this->places[$place];
        return max(abs($person['r'] - $r), abs($person['c'] - $c));
    }

    /** free = not where somebody is standing, if there is such a spot. */
    private function spotBeside(string $place, bool $free = false): array
    {
        $spots = array_values(array_filter($this->cells, function ($cell) use ($place) {
            return $this->beside($cell, $place);
        }));
        if ($free) {
            $spots = array_values(array_filter($spots, function ($cell) {
                return !isset($this->taken[$this->number(...$cell)]);
            })) ?: $spots;
        }
        return $spots[random_int(0, count($spots) - 1)];
    }

    /** Stand around a little, pick somewhere to go, walk there, repeat. */
    private function stroll(int $id): void
    {
        $p = &$this->people[$id];
        if ($p['linger'] > 0) {
            $p['linger']--;
            return;
        }
        if (!$p['goal']) {
            $p['goal'] = random_int(0, 4)
                ? $this->spotBeside(array_keys($this->places)[random_int(0, count($this->places) - 1)])
                : $this->cells[random_int(0, count($this->cells) - 1)];
        }
        [$r, $c] = $this->firstStep([$p['r'], $p['c']], $p['goal']);
        if ($r === $p['r'] && $c === $p['c']) {
            $p['stuck']++;
        } else {
            unset($this->taken[$this->number($p['r'], $p['c'])]);
            $this->taken[$this->number($r, $c)] = $id;
            $p['r'] = $r;
            $p['c'] = $c;
            $p['stuck'] = 0;
        }
        if ([$p['r'], $p['c']] === $p['goal'] || $p['stuck'] > 1) {
            $p['goal'] = null;
            $p['stuck'] = 0;
            $p['linger'] = random_int(1, 4);
        }
    }

    /** Neighbours dance in pairs and change places. After three turns everybody takes a new partner. */
    private function waltz(int $turn): void
    {
        if ($turn % 3 === 0) {
            $this->couples = [];
            $single = array_fill_keys($this->mixed(array_keys($this->people)), true);
            foreach (array_keys($single) as $id) {
                if (!isset($single[$id])) {
                    continue;
                }
                unset($single[$id]);
                foreach ($this->mixed($this->near[$this->number($this->people[$id]['r'], $this->people[$id]['c'])]) as $spot) {
                    $partner = $this->taken[$spot] ?? null;
                    if ($partner !== null && isset($single[$partner])) {
                        unset($single[$partner]);
                        $this->couples[] = [$id, $partner];
                        break;
                    }
                }
            }
        }
        foreach ($this->couples as [$one, $two]) {
            $a = &$this->people[$one];
            $b = &$this->people[$two];
            [$a['r'], $a['c'], $b['r'], $b['c']] = [$b['r'], $b['c'], $a['r'], $a['c']];
            $this->taken[$this->number($a['r'], $a['c'])] = $one;
            $this->taken[$this->number($b['r'], $b['c'])] = $two;
            unset($a, $b);
        }
    }

    /** First step of the shortest free path, or of the path that gets closest. */
    private function firstStep(array $from, array $to): array
    {
        $start = $this->number(...$from);
        $goal = $this->number(...$to);
        if (!isset($this->far[$goal])) {
            foreach ($this->grid() as [$r, $c]) {
                $this->far[$goal][$this->number($r, $c)] = ($r - $to[0]) ** 2 + ($c - $to[1]) ** 2;
            }
        }
        $far = $this->far[$goal];
        $came = [$start => $start];
        $queue = [$start];
        $best = $start;
        $bestFar = $far[$start];
        for ($i = 0; $bestFar > 0 && isset($queue[$i]); $i++) {
            $here = $queue[$i];
            foreach ($this->near[$here] as $spot) {
                if (isset($came[$spot]) || isset($this->taken[$spot]) || isset($this->solid[$spot])) {
                    continue;
                }
                $came[$spot] = $here;
                $queue[] = $spot;
                if ($far[$spot] < $bestFar) {
                    $best = $spot;
                    $bestFar = $far[$spot];
                }
            }
        }
        while ($came[$best] !== $start) {
            $best = $came[$best];
        }
        return [intdiv($best, $this->stage['cols']), $best % $this->stage['cols']];
    }

    private function mixed(array $list): array
    {
        $list = array_values($list);
        for ($i = count($list) - 1; $i > 0; $i--) {
            $j = random_int(0, $i);
            [$list[$i], $list[$j]] = [$list[$j], $list[$i]];
        }
        return $list;
    }
}
