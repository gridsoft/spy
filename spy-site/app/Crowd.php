<?php
declare(strict_types=1);

/**
 * Plays a whole detective round in advance: where the places are, where
 * everybody stands at each step, and at which steps the spy does a job. The
 * phone only receives these steps a few at a time. It is never told how many
 * jobs there are, or who the spy is, until the round ends.
 *
 * Every round is different: the places get new spots and the spy gets a new
 * number of jobs. Some cities have a surprise once in every round: fog, rain or a
 * waltz for a few steps. The spy does no job while it lasts. When even a detective with a perfect memory could not win, the
 * spy has to do one more job, or the round is thrown away.
 */
class Crowd
{
    /** beat = length of one step in ms, cover = people the spy likes to have around, points = for catching the spy, surprise = how many steps it lasts. */
    const LEVELS = [
        'relaxed' => ['people' => 15, 'beat' => 1800, 'cover' => 3, 'points' => 1, 'surprise' => 4],
        'normal'  => ['people' => 18, 'beat' => 1400, 'cover' => 4, 'points' => 2, 'surprise' => 6],
        'expert'  => ['people' => 20, 'beat' => 1200, 'cover' => 5, 'points' => 3, 'surprise' => 8],
    ];

    /** Must match assets/stages.js. more = extra people, jobs = fewest and most jobs, bonus = extra points, surprise = what happens once in a round. */
    const STAGES = [
        // Rome
        1 => ['cols' => 5, 'rows' => 7, 'more' => 0, 'jobs' => [3, 3], 'bonus' => 0, 'exit' => 'scooter',
            'places' => ['gelato', 'column', 'fountain', 'cafe']],
        // Venice
        2 => ['cols' => 6, 'rows' => 7, 'more' => 2, 'jobs' => [2, 4], 'bonus' => 1, 'exit' => 'gondola', 'surprise' => 'fog',
            'places' => ['belltower', 'masks', 'glass', 'telescope', 'fish']],
        // Paris
        3 => ['cols' => 6, 'rows' => 7, 'more' => 3, 'jobs' => [2, 5], 'bonus' => 2, 'exit' => 'metro',
            'places' => ['tickets', 'clock', 'bakery', 'easel', 'bench', 'poster']],
        // London
        4 => ['cols' => 6, 'rows' => 7, 'more' => 4, 'jobs' => [3, 4], 'bonus' => 3, 'exit' => 'bus', 'surprise' => 'umbrellas',
            'places' => ['phonebox', 'guard', 'tea', 'raven', 'sherlock']],
        // Amsterdam
        5 => ['cols' => 6, 'rows' => 7, 'more' => 4, 'jobs' => [2, 5], 'bonus' => 4, 'exit' => 'bike',
            'places' => ['tulips', 'cheese', 'windmill', 'clogs', 'sunflowers', 'catboat']],
        // Berlin
        6 => ['cols' => 6, 'rows' => 7, 'more' => 5, 'jobs' => [3, 5], 'bonus' => 5, 'exit' => 'balloon',
            'places' => ['wall', 'bear', 'sausage', 'trabant', 'worldclock', 'checkpoint']],
        // Prague
        7 => ['cols' => 6, 'rows' => 7, 'more' => 5, 'jobs' => [3, 5], 'bonus' => 6, 'exit' => 'tram',
            'places' => ['astroclock', 'golem', 'puppets', 'robot', 'pastry', 'knight']],
        // Vienna
        8 => ['cols' => 6, 'rows' => 7, 'more' => 5, 'jobs' => [2, 5], 'bonus' => 7, 'exit' => 'carriage', 'surprise' => 'waltz',
            'places' => ['cake', 'piano', 'strauss', 'horse', 'wheel', 'snowglobe']],
        // Athens
        9 => ['cols' => 6, 'rows' => 7, 'more' => 5, 'jobs' => [3, 6], 'bonus' => 8, 'exit' => 'ferry',
            'places' => ['owl', 'vase', 'socrates', 'olive', 'podium', 'gears']],
    ];

    const LONGEST = 170000; // ms, a round that would take longer is thrown away
    const REST = 5;         // at least this many steps between two jobs
    const SUSPECTS = 2;     // at most this many people may fit all the clues in the end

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

    /** @return array{spy:int, places:array, exit:string, steps:array, first:int, last:int} */
    public static function round(string $level, int $stage): array
    {
        do {
            $round = (new self(self::LEVELS[$level], self::STAGES[$stage]))->play();
        } while ($round === null);
        return $round;
    }

    /** Harder level and later stage are worth more. Catching the spy with the first arrest doubles it. */
    public static function points(string $level, int $stage): int
    {
        return self::LEVELS[$level]['points'] + self::STAGES[$stage]['bonus'];
    }

    /** How many stars open the next city. Must match assets/game.js. */
    public static function needs(int $stage): int
    {
        return min(18, 6 + 3 * $stage);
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
        $spare = $this->mixed($this->stage['places']);
        // The first job is at the nearest place, so something happens soon.
        $start = $this->people[$spy];
        usort($spare, function ($a, $b) use ($start) {
            return $this->walk($start, $a) <=> $this->walk($start, $b);
        });
        $spare = array_merge([array_shift($spare)], $this->mixed($spare));
        $jobs = array_splice($spare, 0, random_int($fewest, $most));
        $spare = array_slice($spare, 0, $most - count($jobs)); // more jobs, if the clues are not enough
        $jobs[] = $this->stage['exit'];

        $steps = [['p' => $this->positions(), 'e' => null]];
        $suspects = array_keys($this->people);
        $first = 0;
        $ready = 3; // from this step on the spy may do the next job
        $waited = 0;
        // The surprise comes a few steps after one of the jobs that every round has.
        $before = isset($this->stage['surprise']) ? random_int(1, $fewest) : 0;
        $from = $until = 0;

        for ($step = 1; $step * $level['beat'] < self::LONGEST; $step++) {
            $event = null;
            $surprise = $step >= $from && $step < $until;
            if ($surprise && $this->stage['surprise'] === 'waltz') {
                $this->waltz($step - $from);
                $steps[] = ['p' => $this->positions(), 'e' => null, 's' => 1];
                continue;
            }
            foreach ($this->mixed(array_keys($this->people)) as $id) {
                if ($id !== $spy) {
                    $this->stroll($id);
                    continue;
                }
                // The spy walks like everybody else, only the goals are chosen on purpose.
                $job = $jobs[0];
                $me = &$this->people[$spy];
                if ($step >= $ready && $this->beside([$me['r'], $me['c']], $job)) {
                    $waited++;
                    if (count($this->crowdAt($job)) - 1 >= $level['cover'] || $waited > ($first ? 5 : 1)) {
                        $event = $job;
                        $me['goal'] = null;
                        $me['linger'] = random_int(1, 3);
                    }
                } else {
                    if ($step >= $ready && !($me['goal'] && $this->beside($me['goal'], $job))) {
                        $me['goal'] = $this->spotBeside($job, true);
                        $me['linger'] = min($me['linger'], 1);
                    }
                    $this->stroll($spy);
                }
                unset($me);
            }
            // Everybody has moved before anyone looks, so the spy must still be there.
            $steps[] = ['p' => $this->positions(), 'e' => $event] + ($surprise ? ['s' => 1] : []);
            if ($event !== null) {
                $first = $first ?: $step;
                $ready = $step + self::REST;
                if (--$before === 0) {
                    $from = $step + random_int(3, 5);
                    $until = $from + $level['surprise'];
                    $ready = $until + 2; // a moment to look around again
                }
                $waited = 0;
                array_shift($jobs);
                if (!$jobs) {
                    return ['spy' => $spy, 'places' => $this->places, 'exit' => $this->stage['exit'],
                        'steps' => $steps, 'first' => $first, 'last' => $step];
                }
                $suspects = array_intersect($suspects, $this->crowdAt($event));
                if (count($jobs) === 1 && count($suspects) > self::SUSPECTS) {
                    if (!$spare) {
                        return null; // too many people were at every job, nobody could solve this
                    }
                    array_unshift($jobs, array_shift($spare));
                }
            }
        }
        return null; // the spy got stuck in the crowd: start over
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
