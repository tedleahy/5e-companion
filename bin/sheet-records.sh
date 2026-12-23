# Records that every machine building a milestone can see, kept as Git refs on origin. Source this file.
#
#   refs/sheet-steps/<id>         which machine owns an active step, and what it may change
#   refs/sheet-locks/<milestone>  the step that is closing right now
#
# Each ref points at an empty commit whose message is the record. Git creates or replaces a ref only
# if it still holds the expected commit, so when two machines try at once, exactly one succeeds.

machine=$(uname -n)
record=
record_commit=

# Fetches a ref from origin and prints its commit, or prints nothing when it doesn't exist. FETCH_HEAD
# and the origin/ branches are left alone, because two launches can run in one checkout at once and
# would read or lock each other's.
fetch_ref() {
    local commit
    commit=$(git ls-remote origin "$1" | cut -f 1) || return 1
    [[ -n "$commit" ]] || return 0
    git fetch --quiet --no-write-fetch-head --refmap= origin "$1" && git cat-file -e "$commit" || return 1
    printf '%s' "$commit"
}

# Sets record and record_commit to what the ref holds, or to nothing when it doesn't exist. Fails when
# origin can't be read.
read_record() {
    record=
    record_commit=$(fetch_ref "$1") || return 1
    [[ -z "$record_commit" ]] || record=$(git log -1 --format=%B "$record_commit")
}

# Prints every value of one field of the record last read.
record_field() {
    sed -n "s/^$1: //p" <<< "$record"
}

# Points the ref at a new record and sets record_commit. Fails if the ref no longer holds the expected
# commit. An empty expected commit means that the ref must not exist.
put_record() {
    local ref=$1 expected=$2 message=$3 commit
    # Without the random line, two identical records made in the same second would be the same commit,
    # and Git would tell both writers that they had succeeded.
    commit=$(git commit-tree "$(git mktree < /dev/null)" -m "$message" -m "Record: $(< /proc/sys/kernel/random/uuid)")
    git push --quiet --force-with-lease="$ref:$expected" origin "$commit:$ref" || return 1
    record_commit=$commit
}

# Prints '<branch> <commit>' for the step's branch on origin, or nothing if it hasn't been pushed.
pushed_branch() {
    git ls-remote origin "refs/heads/sheet-m${1%%.*}/$1-*" | awk 'NR == 1 { sub("refs/heads/", "", $2); print $2, $1 }'
}
